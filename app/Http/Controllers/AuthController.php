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
        $user = Users::where('email', $request->email)->first();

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

        if (!$user || !Hash::check($request->password, $user->password)) {
            LoginAudit::create([
                'userName' => $request['email'],
                'loginTime' => Carbon::now(),
                'remoteIP' => $remoteIP,
                'status' => 'Error',
                'latitude' => $request['latitude'],
                'longitude' => $request['longitude']
            ])->save();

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

        try {
            $user->accessFailedCount = 0;
            $user->lockoutEnd = null;
            $user->save();
        } catch (\Throwable $e) {
        }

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

        $token = Auth::claims([])->attempt($credentials);
        if (!$token) {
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

        // For default/no-role users, explicitly remove restricted claims
        if (!$hasActiveRoles && !empty($userClaims)) {
            $userClaims = array_values(array_filter($userClaims, function ($c) {
                return $c !== 'ASSIGNED_DOCUMENTS_SEND_EMAIL'
                    && $c !== 'DOCUMENT_SUBMISSIONS_ARCHIVE';
            }));
        }

        if (!$hasActiveRoles && count($userClaims) === 0) {
            $userClaims = [
                'DASHBOARD_VIEW_DASHBOARD',
                'ALL_DOCUMENTS_VIEW_DOCUMENTS',
                'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT',
                'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION',
                'PROFILES_VIEW_MY_PROFILE',
                'DOCUMENT_SUBMISSIONS_VIEW',
                'DOCUMENT_SUBMISSIONS_COMMENT',
                'DOCUMENT_SUBMISSIONS_DOWNLOAD',
            ];
        }

        $userClaims = array_values(array_unique($userClaims));
        sort($userClaims);

        $user->claims = $userClaims;

        $sessionId = (string) \Illuminate\Support\Str::uuid();
        try {
            \App\Models\Users::where('id', $user->id)->update(['current_session_id' => $sessionId]);
        } catch (\Throwable $e) {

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
        // Try to ensure a token is present, even if Authorization header is missing
        $token = null;
        try { $token = Auth::getToken(); } catch (\Throwable $e) {}
        if (!$token) {
            $alt = request()->bearerToken() ?: request()->header('X-Auth-Token') ?: request()->input('token');
            if ($alt) {
                try {
                    \PHPOpenSourceSaver\JWTAuth\Facades\JWTAuth::setToken($alt);
                    $token = Auth::getToken();
                } catch (\Throwable $e) {
                }
            }
        }
        try {
        $userId = Auth::parseToken()->getPayload()->get('userId');
        } catch (\Throwable $e) {
            return response()->json(['status' => 'error', 'message' => 'Unauthenticated'], 401);
        }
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

        // For default/no-role users, explicitly remove restricted claims
        if (!$hasActiveRoles && !empty($userClaims)) {
            $userClaims = array_values(array_filter($userClaims, function ($c) {
                return $c !== 'ASSIGNED_DOCUMENTS_SEND_EMAIL'
                    && $c !== 'DOCUMENT_SUBMISSIONS_ARCHIVE';
            }));
        }

        if (!$hasActiveRoles && count($userClaims) === 0) {
            $userClaims = [
                'DASHBOARD_VIEW_DASHBOARD',
                'ALL_DOCUMENTS_VIEW_DOCUMENTS',
                'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT',
                'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION',
                'PROFILES_VIEW_MY_PROFILE',
                'DOCUMENT_SUBMISSIONS_VIEW',
                'DOCUMENT_SUBMISSIONS_COMMENT',
                'DOCUMENT_SUBMISSIONS_DOWNLOAD',
            ];
        }

        $userClaims = array_values(array_unique($userClaims));
        sort($userClaims);

        $user->claims = $userClaims;
        $incomingSid = null;
        try { $incomingSid = Auth::parseToken()->getPayload()->get('sid'); } catch (\Throwable $e) {}
        if ($incomingSid && $user && $user->current_session_id && $incomingSid !== $user->current_session_id) {
            return response()->json(['message' => 'SESSION_REVOKED'], 401);
        }

        $sid = $user->current_session_id ?: ((string) \Illuminate\Support\Str::uuid());
        if (!$user->current_session_id) {
            try { \App\Models\Users::where('id', $user->id)->update(['current_session_id' => $sid]); } catch (\Throwable $e) {}
        }

        try {
            $refreshed = Auth::claims(array('claims' => $userClaims, 'email' => $user->email, 'userId' => $user->id, 'sid' => $sid))->refresh($token);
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
                    'token' => $refreshed,
                'type' => 'bearer',
            ]
        ]);
        } catch (\PHPOpenSourceSaver\JWTAuth\Exceptions\TokenBlacklistedException $e) {
            return response()->json([
                'status' => 'error',
                'code' => 'TOKEN_BLACKLISTED',
                'message' => 'Session expired. Please sign in again.'
            ], 401);
        } catch (\PHPOpenSourceSaver\JWTAuth\Exceptions\TokenInvalidException $e) {
            return response()->json([
                'status' => 'error',
                'code' => 'TOKEN_INVALID',
                'message' => 'Invalid token. Please sign in again.'
            ], 401);
        } catch (\PHPOpenSourceSaver\JWTAuth\Exceptions\JWTException $e) {
            return response()->json([
                'status' => 'error',
                'code' => 'TOKEN_ERROR',
                'message' => 'Token error. Please sign in again.'
            ], 401);
        } catch (\Throwable $e) {
            \Log::error('auth.refresh error', ['error' => $e->getMessage()]);
            return response()->json(['status' => 'error', 'message' => 'Server Error'], 500);
        }
    }

    public function register(Request $request)
    {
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
                'roleIds' => []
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
                    $ip = trim($ip);
                    if (filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false) {
                        return $ip;
                    }
                }
            }
        }
        return request()->ip(); 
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
    
        }
        try { Auth::invalidate(true); } catch (\Throwable $e) {}
        return response()->json([
            'status' => 'success',
            'message' => 'Logged out'
        ]);
    }
}
