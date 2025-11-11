<?php

namespace App\Http\Controllers;

use App\Models\LoginAudit;
use App\Models\Users;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Http\Request;
use App\Repositories\Contracts\UserRepositoryInterface;
use Carbon\Carbon;

class AuthController extends Controller
{
    private $userRepository;
    public function __construct(UserRepositoryInterface $userRepository)
    {
        $this->userRepository = $userRepository;
    }

    public function login(Request $request)
    {
        $credentials = $request->only('email', 'password');
        $remoteIP = $this->getIp();

        // Fetch user by email
        $user = Users::where('email', $request->email)->first();

        // If lockout policy applies and account is currently locked, block immediately
        if ($user && ($user->lockoutEnabled ?? false)) {
            $lockoutEnd = $user->lockoutEnd ? Carbon::parse($user->lockoutEnd) : null;
            if ($lockoutEnd && Carbon::now()->lt($lockoutEnd)) {
                LoginAudit::create([
                    'userName' => $request['email'],
                    'loginTime' => Carbon::now(),
                    'remoteIP' => $remoteIP,
                    'status' => 'Locked',
                    'latitude' => $request['latitude'],
                    'longitude' => $request['longitude']
                ])->save();

                return response()->json([
                    'status' => 'error',
                    'message' => 'Account locked. Try again at ' . $lockoutEnd->toDateTimeString(),
                ], 423);
            }
        }

        // Validate credentials first (without issuing a token)
        if (!$user || !Hash::check($request->password, $user->password)) {
            LoginAudit::create([
                'userName' => $request['email'],
                'loginTime' => Carbon::now(),
                'remoteIP' => $remoteIP,
                'status' => 'Error',
                'latitude' => $request['latitude'],
                'longitude' => $request['longitude']
            ])->save();

            // Increment failed count and possibly lock the account (for existing users only)
            if ($user) {
                $user->accessFailedCount = (int) ($user->accessFailedCount ?? 0) + 1;
                $threshold = (int) config('constants.LOCKOUT_MAX_ATTEMPTS', 5);
                if (($user->lockoutEnabled ?? false) && $user->accessFailedCount >= $threshold) {
                    $minutes = (int) config('constants.LOCKOUT_DURATION_MINUTES', 15);
                    $user->lockoutEnd = Carbon::now()->addMinutes($minutes);
                    $user->save();

                    return response()->json([
                        'status' => 'error',
                        'message' => 'Account locked. Try again at ' . Carbon::parse($user->lockoutEnd)->toDateTimeString(),
                    ], 423);
                }
                $user->save();
            }

            return response()->json([
                'status' => 'error',
                'message' => 'Unauthorized',
            ], 401);
        }

        // Block login for users who haven't finished email verification
        if (!$user->emailConfirmed || $user->status !== 'verified') {
            LoginAudit::create([
            'userName' => $request['email'],
            'loginTime' => Carbon::now(),
            'remoteIP' => $remoteIP,
                'status' => 'Unverified',
            'latitude' => $request['latitude'],
            'longitude' => $request['longitude']
            ])->save();

            return response()->json([
                'status' => 'error',
                'code' => 'VERIFICATION_REQUIRED',
                'message' => 'Email not verified. Please verify your account to continue.',
                'email' => $user->email,
                'userId' => $user->id
            ], 403);
        }

        // Successful password check. Reset failed counters
        try {
            $user->accessFailedCount = 0;
            $user->lockoutEnd = null;
            $user->save();
        } catch (\Throwable $e) {
            // ignore reset errors
        }

        // If user has 2FA enabled, require a valid twoFactorCode before issuing token
        if ($user->twoFactorEnabled) {
            $twoFactorCode = (string) ($request->input('twoFactorCode') ?? '');
            if ($twoFactorCode === '') {
                return response()->json([
                    'status' => 'error',
                    'code' => 'TWO_FACTOR_REQUIRED',
                    'message' => 'Two-factor code required.'
                ], 401);
            }
            try {
                $secretEncrypted = $user->two_factor_secret;
                if (!$secretEncrypted) {
                    // Safety: if enabled but no secret, deny
                    return response()->json([
                        'status' => 'error',
                        'message' => 'Two-factor authentication misconfigured'
                    ], 500);
                }
                $secret = \Illuminate\Support\Facades\Crypt::decryptString($secretEncrypted);
            } catch (\Throwable $e) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Two-factor authentication secret error'
                ], 500);
            }
            if (!\App\Support\Totp::verifyCode($secret, $twoFactorCode)) {
                // Optionally tie 2FA failures into lockout policy
                $user->accessFailedCount = (int) ($user->accessFailedCount ?? 0) + 1;
                $threshold = (int) config('constants.LOCKOUT_MAX_ATTEMPTS', 5);
                if (($user->lockoutEnabled ?? false) && $user->accessFailedCount >= $threshold) {
                    $minutes = (int) config('constants.LOCKOUT_DURATION_MINUTES', 15);
                    $user->lockoutEnd = \Carbon\Carbon::now()->addMinutes($minutes);
                }
                $user->save();
                return response()->json([
                    'status' => 'error',
                    'message' => 'Invalid two-factor code.'
                ], 401);
            }
        }

        // Credentials valid and user verified — issue token
        $token = Auth::claims([])->attempt($credentials);
        if (!$token) {
            // Fallback safety (should not happen since we checked Hash above)
            LoginAudit::create([
                'userName' => $request['email'],
                'loginTime' => Carbon::now(),
                'remoteIP' => $remoteIP,
                'status' => 'Error',
                'latitude' => $request['latitude'],
                'longitude' => $request['longitude']
            ])->save();

            return response()->json([
                'status' => 'error',
                'message' => 'Unauthorized',
            ], 401);
        }

        LoginAudit::create([
            'userName' => $request['email'],
            'loginTime' => Carbon::now(),
            'remoteIP' => $remoteIP,
            'status' => 'Success',
            'latitude' => $request['latitude'],
            'longitude' => $request['longitude']
        ])->save();

        $user = Auth::user();

        // Only include non-deleted roles in claims aggregation
        $userClaimsFromRole =  DB::table('userRoles')
            ->select('roleClaims.claimType')
            ->leftJoin('roles', 'roles.id', '=', 'userRoles.roleId')
            ->leftJoin('roleClaims', 'roleClaims.roleId', '=', 'roles.id')
            ->where('userRoles.userId', '=', $user->id)
            ->where('roles.isDeleted', '=', 0)
            ->get()
            ->toArray();

        $userIndividualClaims = DB::table('userClaims')
            ->select('claimType')
            ->where('userClaims.userId', '=', $user->id)
            ->get()
            ->toArray();

        $allClaimsObjArray = array_merge($userClaimsFromRole, $userIndividualClaims);

        $userClaims = array_map(function ($value) {
            return $value->claimType;
        }, $allClaimsObjArray);

        // Fallback to default minimal permissions when the user has no active roles and no user-level claims
        $hasActiveRoles = DB::table('userRoles')
            ->leftJoin('roles', 'roles.id', '=', 'userRoles.roleId')
            ->where('userRoles.userId', '=', $user->id)
            ->where('roles.isDeleted', '=', 0)
            ->exists();

        if (!$hasActiveRoles && count($userClaims) === 0) {
            $userClaims = [
                'DASHBOARD_VIEW_DASHBOARD',
                'ALL_DOCUMENTS_VIEW_DOCUMENTS',
                'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT',
                'ASSIGNED_DOCUMENTS_SEND_EMAIL',
                'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION',
                'PROFILES_VIEW_MY_PROFILE',
                // Ensure default/no-role users have submissions feature by default
                'DOCUMENT_SUBMISSIONS_VIEW',
                'DOCUMENT_SUBMISSIONS_COMMENT',
                'DOCUMENT_SUBMISSIONS_DOWNLOAD',
            ];
        }

        $userClaims = array_values(array_unique($userClaims));
        sort($userClaims);

        $user->claims = $userClaims;

        // Create a new single-session id and persist it so previous sessions are invalidated
        $sessionId = (string) \Illuminate\Support\Str::uuid();
        try {
            \App\Models\Users::where('id', $user->id)->update(['current_session_id' => $sessionId]);
        } catch (\Throwable $e) {
            // ignore; single-session enforcement will be inactive until migration runs
        }

        $token = Auth::claims(array('claims' => $userClaims, 'email' => $user->email, 'userId' => $user->id, 'sid' => $sessionId))->attempt($credentials);

        return response()->json([
            'status' => 'success',
            'claims' => $userClaims,
            'user' => [
                'id' => $user->id,
                'firstName' =>  $user->firstName,
                'lastName' => $user->lastName,
                'email' => $user->email,
                'userName' => $user->userName,
                'phoneNumber' => $user->phoneNumber
            ],
            'authorisation' => [
                'token' => $token,
                'type' => 'bearer',
            ]
        ]);
    }

    public function refresh()
    {
        $userId = Auth::parseToken()->getPayload()->get('userId');
        $token = Auth::getToken();
        $user = $this->userRepository->findUser($userId);

        $userClaimsFromRole =  DB::table('userRoles')
            ->select('roleClaims.claimType')
            ->leftJoin('roles', 'roles.id', '=', 'userRoles.roleId')
            ->leftJoin('roleClaims', 'roleClaims.roleId', '=', 'roles.id')
            ->where('userRoles.userId', '=', $user->id)
            ->where('roles.isDeleted', '=', 0)
            ->get()
            ->toArray();

        $userIndividualClaims = DB::table('userClaims')
            ->select('claimType')
            ->where('userClaims.userId', '=', $user->id)
            ->get()
            ->toArray();

        $allClaimsObjArray = array_merge($userClaimsFromRole, $userIndividualClaims);

        $userClaims = array_map(function ($value) {
            return $value->claimType;
        }, $allClaimsObjArray);

        $hasActiveRoles = DB::table('userRoles')
            ->leftJoin('roles', 'roles.id', '=', 'userRoles.roleId')
            ->where('userRoles.userId', '=', $user->id)
            ->where('roles.isDeleted', '=', 0)
            ->exists();

        if (!$hasActiveRoles && count($userClaims) === 0) {
            $userClaims = [
                'DASHBOARD_VIEW_DASHBOARD',
                'ALL_DOCUMENTS_VIEW_DOCUMENTS',
                'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT',
                'ASSIGNED_DOCUMENTS_SEND_EMAIL',
                'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION',
                'PROFILES_VIEW_MY_PROFILE',
                // Ensure default/no-role users have submissions feature by default
                'DOCUMENT_SUBMISSIONS_VIEW',
                'DOCUMENT_SUBMISSIONS_COMMENT',
                'DOCUMENT_SUBMISSIONS_DOWNLOAD',
            ];
        }

        $userClaims = array_values(array_unique($userClaims));
        sort($userClaims);

        $user->claims = $userClaims;

        // Block refresh if the token's session id no longer matches the user's current session id
        $incomingSid = null;
        try { $incomingSid = Auth::parseToken()->getPayload()->get('sid'); } catch (\Throwable $e) {}
        if ($incomingSid && $user && $user->current_session_id && $incomingSid !== $user->current_session_id) {
            return response()->json(['message' => 'SESSION_REVOKED'], 401);
        }

        $sid = $user->current_session_id ?: ((string) \Illuminate\Support\Str::uuid());
        if (!$user->current_session_id) {
            try { \App\Models\Users::where('id', $user->id)->update(['current_session_id' => $sid]); } catch (\Throwable $e) {}
        }

        $token = Auth::claims(array('claims' => $userClaims, 'email' => $user->email, 'userId' => $user->id, 'sid' => $sid))->refresh($token);

        return response()->json([
            'status' => 'success',
            'claims' => $userClaims,
            'user' => [
                'id' => $user->id,
                'firstName' =>  $user->firstName,
                'lastName' => $user->lastName,
                'email' => $user->email,
                'userName' => $user->userName,
                'phoneNumber' => $user->phoneNumber
            ],
            'authorisation' => [
                'token' => $token,
                'type' => 'bearer',
            ]
        ]);
    }

    public function register(Request $request)
    {
        // Optionally block direct registration if disabled
        if (!config('constants.ALLOW_DIRECT_REGISTER')) {
            return response()->json([
                'status' => 'error',
                'message' => 'Direct registration is disabled. Please use email verification.',
            ], 403);
        }

        $validator = Validator::make($request->all(), [
            'firstName' => 'required|string|max:191',
            'lastName' => 'required|string|max:191',
            'email' => 'required|string|email|max:191|unique:users',
            'password' => 'required|string|min:6|confirmed',
            'phoneNumber' => 'nullable|string|max:20',
            'departmentId' => 'required|exists:departments,id',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => 'Validation failed',
                'errors' => $validator->errors()
            ], 422);
        }

        try {
            $userData = [
                'firstName' => $request->firstName,
                'lastName' => $request->lastName,
                'email' => $request->email,
                'userName' => $request->email,
                'normalizedUserName' => strtoupper($request->email),
                'normalizedEmail' => strtoupper($request->email),
                'emailConfirmed' => true,
                'status' => 'verified',
                'password' => Hash::make($request->password),
                'securityStamp' => '',
                'concurrencyStamp' => '',
                'phoneNumber' => $request->phoneNumber,
                'phoneNumberConfirmed' => false,
                'twoFactorEnabled' => false,
                'lockoutEnd' => null,
                'lockoutEnabled' => true,
                'accessFailedCount' => 0,
                'departmentId' => $request->departmentId,
                'isDeleted' => 0,
                'roleIds' => [] // No roles assigned by default
            ];

            $user = $this->userRepository->createUser($userData);

            return response()->json([
                'status' => 'success',
                'message' => 'User registered successfully',
                'user' => [
                    'id' => $user->id,
                    'firstName' => $user->firstName,
                    'lastName' => $user->lastName,
                    'email' => $user->email,
                    'userName' => $user->userName,
                    'phoneNumber' => $user->phoneNumber
                ]
            ], 201);

        } catch (\Exception $e) {
            return response()->json([
                'status' => 'error',
                'message' => 'Registration failed',
                'error' => $e->getMessage()
            ], 500);
        }
    }

    public function testToken()
    {
        $token = Auth::parseToken();
        return $token->getPayload()->get('Peter');
    }

    public function getIp()
    {
        foreach (array('HTTP_CLIENT_IP', 'HTTP_X_FORWARDED_FOR', 'HTTP_X_FORWARDED', 'HTTP_X_CLUSTER_CLIENT_IP', 'HTTP_FORWARDED_FOR', 'HTTP_FORWARDED', 'REMOTE_ADDR') as $key) {
            if (array_key_exists($key, $_SERVER) === true) {
                foreach (explode(',', $_SERVER[$key]) as $ip) {
                    $ip = trim($ip); // just to be safe
                    if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false) {
                        return $ip;
                    }
                }
            }
        }
        return request()->ip(); // it will return the server IP if the client IP is not found using this method.
    }

    public function logout(Request $request)
    {
        try {
            $payload = Auth::parseToken()->getPayload();
            $userId = $payload->get('userId');
            if ($userId) {
                \App\Models\Users::where('id', $userId)->update(['current_session_id' => null]);
            }
        } catch (\Throwable $e) {
            // ignore
        }
        try { Auth::invalidate(true); } catch (\Throwable $e) {}
        return response()->json([
            'status' => 'success',
            'message' => 'Logged out'
        ]);
    }
}
