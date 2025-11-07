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
        $token = Auth::claims([])->attempt($credentials);
        $remoteIP = $this->getIp();

        $model = LoginAudit::create([
            'userName' => $request['email'],
            'loginTime' => Carbon::now(),
            'remoteIP' => $remoteIP,
            'status' => $token ? 'Success' : 'Error',
            'latitude' => $request['latitude'],
            'longitude' => $request['longitude']
        ]);

        $model->save();

        if (!$token) {
            return response()->json([
                'status' => 'error',
                'message' => 'Unauthorized',
            ], 401);
        }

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

        $token = Auth::claims(array('claims' => $userClaims, 'email' => $user->email, 'userId' => $user->id))->attempt($credentials);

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

        $token = Auth::claims(array('claims' => $userClaims, 'email' => $user->email, 'userId' => $user->id))->refresh($token);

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
                'password' => Hash::make($request->password),
                'securityStamp' => '',
                'concurrencyStamp' => '',
                'phoneNumber' => $request->phoneNumber,
                'phoneNumberConfirmed' => false,
                'twoFactorEnabled' => false,
                'lockoutEnd' => null,
                'lockoutEnabled' => false,
                'accessFailedCount' => 0,
                'departmentId' => $request->departmentId,
                'isDeleted' => 0,
                'roleIds' => [] // No roles assigned by default
            ];

            $user = $this->userRepository->createUser($userData);

            // Assign default user claims
            $defaultClaims = [
                'DASHBOARD_VIEW_DASHBOARD',
                // Removed ALL_DOCUMENTS_VIEW_DOCUMENTS for default users
                'ASSIGNED_DOCUMENTS_DOWNLOAD_DOCUMENT',
                'ASSIGNED_DOCUMENTS_SEND_EMAIL',
                'ASSIGNED_DOCUMENTS_UPLOAD_OWN_VERSION',
                'ASSIGNED_DOCUMENTS_VIEW_DOCUMENTS',
                'PROFILES_VIEW_MY_PROFILE',
                // Default claims for submissions feature
                'DOCUMENT_SUBMISSIONS_VIEW',
                'DOCUMENT_SUBMISSIONS_COMMENT',
                'DOCUMENT_SUBMISSIONS_DOWNLOAD',
            ];

            foreach ($defaultClaims as $claimType) {
                $actionId = \App\Models\Actions::where('code', $claimType)->value('id');
                if (!$actionId) {
                    \Illuminate\Support\Facades\Log::warning("Missing action for claimType: $claimType during user registration for user ID: {$user->id}, email: {$user->email}");
                }
                \App\Models\UserClaims::create([
                    'id' => \Illuminate\Support\Str::uuid(),
                    'userId' => $user->id,
                    'actionId' => $actionId ?? null, // Set to null if missing
                    'claimType' => $claimType,
                ]);
            }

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
}
