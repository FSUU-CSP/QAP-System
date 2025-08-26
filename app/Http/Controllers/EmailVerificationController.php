<?php

namespace App\Http\Controllers;

use App\Models\Users;
use App\Services\EmailVerificationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\Hash;
use Carbon\Carbon;
use App\Repositories\Contracts\UserRepositoryInterface;

class EmailVerificationController extends Controller
{
    private $emailVerificationService;
    private $userRepository;

    public function __construct(EmailVerificationService $emailVerificationService, UserRepositoryInterface $userRepository)
    {
        $this->emailVerificationService = $emailVerificationService;
        $this->userRepository = $userRepository;
    }

    /**
     * Send verification email with OTP
     */
    public function sendVerification(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'email' => 'required|email|max:191',
            'firstName' => 'required|string|max:191',
            'lastName' => 'required|string|max:191',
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

        // Validate email domain (@urios.edu.ph only)
        if (!$this->emailVerificationService->validateEmailDomain($request->email)) {
            return response()->json([
                'status' => 'error',
                'message' => 'Only @urios.edu.ph email addresses are allowed for registration.'
            ], 422);
        }

        // Check if email already exists
        if (Users::where('email', $request->email)->exists()) {
            return response()->json([
                'status' => 'error',
                'message' => 'This email address is already registered.'
            ], 409);
        }

        try {
            // Generate verification code
            $verificationCode = $this->emailVerificationService->generateVerificationCode();
            $expiresAt = Carbon::now()->addSeconds(120);

            // Create user with pending status
            $userData = [
                'firstName' => $request->firstName,
                'lastName' => $request->lastName,
                'email' => $request->email,
                'userName' => $request->email,
                'normalizedUserName' => strtoupper($request->email),
                'normalizedEmail' => strtoupper($request->email),
                'emailConfirmed' => false,
                'verification_code' => $verificationCode,
                'verification_expires_at' => $expiresAt,
                'status' => 'pending',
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

            // Send verification email
            $emailSent = $this->emailVerificationService->sendVerificationEmail(
                $request->email,
                $verificationCode,
                $request->firstName
            );

            if (!$emailSent) {
                // If email fails, delete the user and return error
                $user->delete();
                return response()->json([
                    'status' => 'error',
                    'message' => 'Failed to send verification email. Please try again.'
                ], 500);
            }

            return response()->json([
                'status' => 'success',
                'message' => 'Verification code sent to your email. Please check your inbox and enter the 6-digit code.',
                'userId' => $user->id
            ], 200);

        } catch (\Exception $e) {
            return response()->json([
                'status' => 'error',
                'message' => 'Registration failed. Please try again.',
                'error' => $e->getMessage()
            ], 500);
        }
    }

    /**
     * Verify email with OTP
     */
    public function verifyEmail(Request $request)
    {
        // Debug: Log the incoming request data
        \Log::info('Verification request data:', $request->all());
        
        $validator = Validator::make($request->all(), [
            'userId' => 'required',
            'verificationCode' => 'required|digits:6',
        ]);

        if ($validator->fails()) {
            // Debug: Log validation errors
            \Log::error('Verification validation failed:', $validator->errors()->toArray());
            return response()->json([
                'status' => 'error',
                'message' => 'Validation failed',
                'errors' => $validator->errors()
            ], 422);
        }

        try {
            // Handle LazyUuid objects from frontend
            $userId = $request->input('userId');
            \Log::info('Raw userId input:', ['type' => gettype($userId), 'value' => $userId]);
            
            if (is_object($userId) && method_exists($userId, 'toString')) {
                $userId = $userId->toString();
            } elseif (is_array($userId) && isset($userId['uuid'])) {
                $userId = $userId['uuid'];
            } elseif (is_string($userId) && $userId === '[object Object]') {
                // Handle case where frontend sends [object Object]
                \Log::error('Frontend sent [object Object] as userId - this indicates a frontend issue');
                return response()->json([
                    'status' => 'error',
                    'message' => 'Invalid user ID format. Please try refreshing the page and registering again.'
                ], 400);
            } else {
                $userId = (string) $userId;
            }
            
            \Log::info('Processed userId:', ['original' => $request->input('userId'), 'processed' => $userId]);
            
            // Handle verification code - ensure it's a string
            $verificationCodeInput = $request->input('verificationCode');
            \Log::info('Raw verification code input:', ['type' => gettype($verificationCodeInput), 'value' => $verificationCodeInput]);
            
            // Handle different possible formats - be more aggressive
            $verificationCode = '';
            if (is_array($verificationCodeInput)) {
                \Log::info('Input is array, keys:', array_keys($verificationCodeInput));
                if (isset($verificationCodeInput[0])) {
                    $verificationCode = (string) $verificationCodeInput[0];
                } elseif (isset($verificationCodeInput['verificationCode'])) {
                    $verificationCode = (string) $verificationCodeInput['verificationCode'];
                } elseif (isset($verificationCodeInput['value'])) {
                    $verificationCode = (string) $verificationCodeInput['value'];
                } else {
                    // Try to get the first value from the array
                    $firstValue = reset($verificationCodeInput);
                    $verificationCode = (string) $firstValue;
                }
                \Log::info('Extracted from array:', ['value' => $verificationCode]);
            } else {
                $verificationCode = (string) $verificationCodeInput;
            }
            
            // Clean the verification code - remove non-digits
            $verificationCode = preg_replace('/\D/', '', $verificationCode);

            \Log::info('Final processed inputs:', [
                'original_userId' => $request->input('userId'), 
                'processed_userId' => $userId,
                'original_verificationCode' => $request->input('verificationCode'),
                'final_verificationCode' => $verificationCode
            ]);

            $user = Users::where('id', $userId)->first();

            if (!$user) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'User not found.'
                ], 404);
            }

            if ($user->status !== 'pending') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Email already verified or account status is invalid.'
                ], 400);
            }

            if ($user->verification_code !== $verificationCode) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Invalid verification code.'
                ], 400);
            }

            if ($this->emailVerificationService->isVerificationCodeExpired($user->verification_expires_at)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Verification code has expired. Please request a new one.'
                ], 400);
            }

            // Update user status to verified
            $user->update([
                'emailConfirmed' => true,
                'email_verified_at' => Carbon::now(),
                'status' => 'verified',
                'verification_code' => null,
                'verification_expires_at' => null
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'Email verified successfully! Your account is now pending admin approval.',
                'user' => [
                    'id' => $user->id,
                    'firstName' => $user->firstName,
                    'lastName' => $user->lastName,
                    'email' => $user->email,
                    'status' => $user->status
                ]
            ], 200);

        } catch (\Exception $e) {
            \Log::error('Verification exception:', ['error' => $e->getMessage(), 'trace' => $e->getTraceAsString()]);
            return response()->json([
                'status' => 'error',
                'message' => 'Verification failed. Please try again.',
                'error' => $e->getMessage()
            ], 500);
        }
    }

    /**
     * Resend verification code
     */
    public function resendVerification(Request $request)
    {
        $validator = Validator::make($request->all(), [
            'email' => 'required|email|max:191',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => 'Validation failed',
                'errors' => $validator->errors()
            ], 422);
        }

        try {
            $user = Users::where('email', $request->email)->first();

            if (!$user) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'User not found.'
                ], 404);
            }

            if ($user->status !== 'pending') {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Email already verified or account status is invalid.'
                ], 400);
            }

            // Generate new verification code
            $verificationCode = $this->emailVerificationService->generateVerificationCode();
            $expiresAt = Carbon::now()->addSeconds(120);

            // Update user with new verification code
            $user->update([
                'verification_code' => $verificationCode,
                'verification_expires_at' => $expiresAt
            ]);

            // Send new verification email
            $emailSent = $this->emailVerificationService->sendVerificationEmail(
                $user->email,
                $verificationCode,
                $user->firstName
            );

            if (!$emailSent) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Failed to send verification email. Please try again.'
                ], 500);
            }

            return response()->json([
                'status' => 'success',
                'message' => 'New verification code sent to your email.',
                'userId' => $user->id
            ], 200);

        } catch (\Exception $e) {
            return response()->json([
                'status' => 'error',
                'message' => 'Failed to resend verification code. Please try again.',
                'error' => $e->getMessage()
            ], 500);
        }
    }
}
