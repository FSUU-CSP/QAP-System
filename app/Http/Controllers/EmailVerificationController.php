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
            'agreeToTerms' => 'required|accepted',
        ]);

        if ($validator->fails()) {
            return response()->json([
                'status' => 'error',
                'message' => 'Validation failed',
                'errors' => $validator->errors()
            ], 422);
        }

        // Validate email domain against allow-list
        if (!$this->emailVerificationService->validateEmailDomain($request->email)) {
            $allowed = implode(', ', $this->emailVerificationService->allowedDomains());
            return response()->json([
                'status' => 'error',
                'message' => 'Only the following email domains are allowed: ' . $allowed
            ], 422);
        }

        // If email exists and is pending, behave idempotently: re-send code (with cooldown) and return success.
        // Expand lookup to include normalized fields and username to catch duplicates before hitting unique constraints.
        $normalizedEmail = strtoupper($request->email);
        $existing = Users::where('email', $request->email)
            ->orWhere('normalizedEmail', $normalizedEmail)
            ->orWhere('userName', $request->email)
            ->orWhere('normalizedUserName', $normalizedEmail)
            ->first();
        if ($existing) {
            if (($existing->status ?? '') === 'pending') {
                $cooldown = (int) config('constants.OTP_RESEND_COOLDOWN_SECONDS', 30);
                if ($existing->last_verification_sent_at && Carbon::parse($existing->last_verification_sent_at)->diffInSeconds(Carbon::now()) < $cooldown) {
                    return response()->json([
                        'status' => 'error',
                        'message' => 'A code was sent recently. Please wait a moment and try again.'
                    ], 429);
                }

                $verificationCode = $this->emailVerificationService->generateVerificationCode();
                $expiresAt = Carbon::now()->addSeconds((int) config('constants.OTP_EXPIRES_SECONDS', 300));

                $existing->update([
                    'verification_code' => $verificationCode,
                    'verification_expires_at' => $expiresAt,
                    'verification_attempts' => 0,
                    'last_verification_sent_at' => Carbon::now(),
                ]);

                $emailSent = $this->emailVerificationService->sendVerificationEmail(
                    $existing->email,
                    $verificationCode,
                    $existing->firstName ?? ''
                );

                if (!$emailSent) {
                    return response()->json([
                        'status' => 'error',
                        'message' => 'Failed to send verification email. Please try again.'
                    ], 500);
                }

                return response()->json([
                    'status' => 'success',
                    'message' => 'We re-sent the verification code. Please check your email.',
                    'userId' => $existing->id
                ], 200);
            }

            // Existing and not pending → already registered
            return response()->json([
                'status' => 'error',
                'message' => 'This email address is already registered.'
            ], 409);
        }

        try {
            // Generate verification code
            $verificationCode = $this->emailVerificationService->generateVerificationCode();
            $expiresAt = Carbon::now()->addSeconds((int) config('constants.OTP_EXPIRES_SECONDS', 300));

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
                'lockoutEnabled' => true,
                'accessFailedCount' => 0,
                'departmentId' => $request->departmentId,
                'isDeleted' => 0,
                'roleIds' => [], // No roles assigned by default
                'verification_attempts' => 0,
                'last_verification_sent_at' => Carbon::now(),
                'terms_accepted_at' => Carbon::now(),
            ];

            $user = $this->userRepository->createUser($userData);

            // If repository returned a JsonResponse (e.g., 409 duplicate), translate it into our idempotent flow.
            if ($user instanceof \Illuminate\Http\JsonResponse) {
                $status = $user->getStatusCode();
                if ($status === 409) {
                    // Another process likely created the record; resolve and proceed idempotently
                    $resolved = Users::where('email', $request->email)
                        ->orWhere('normalizedEmail', $normalizedEmail)
                        ->orWhere('userName', $request->email)
                        ->orWhere('normalizedUserName', $normalizedEmail)
                        ->first();
                    if ($resolved) {
                        if (($resolved->status ?? '') === 'pending') {
                            $cooldown = (int) config('constants.OTP_RESEND_COOLDOWN_SECONDS', 30);
                            if ($resolved->last_verification_sent_at && Carbon::parse($resolved->last_verification_sent_at)->diffInSeconds(Carbon::now()) < $cooldown) {
                                return response()->json([
                                    'status' => 'error',
                                    'message' => 'A code was sent recently. Please wait a moment and try again.'
                                ], 429);
                            }
                            $verificationCode = $this->emailVerificationService->generateVerificationCode();
                            $expiresAt = Carbon::now()->addSeconds((int) config('constants.OTP_EXPIRES_SECONDS', 300));
                            $resolved->update([
                                'verification_code' => $verificationCode,
                                'verification_expires_at' => $expiresAt,
                                'verification_attempts' => 0,
                                'last_verification_sent_at' => Carbon::now(),
                            ]);
                            $emailSent = $this->emailVerificationService->sendVerificationEmail(
                                $resolved->email,
                                $verificationCode,
                                $resolved->firstName ?? ''
                            );
                            if (!$emailSent) {
                                return response()->json([
                                    'status' => 'error',
                                    'message' => 'Failed to send verification email. Please try again.'
                                ], 500);
                            }
                            return response()->json([
                                'status' => 'success',
                                'message' => 'We re-sent the verification code. Please check your email.',
                                'userId' => $resolved->id
                            ], 200);
                        }
                        // Already verified
                        return response()->json([
                            'status' => 'error',
                            'code' => 'ALREADY_REGISTERED',
                            'message' => 'This email address is already registered.'
                        ], 409);
                    }
                }
                // Unknown error wrapper; return as-is
                return $user;
            }
            // Safety: ensure we actually have a Users model
            if (!($user instanceof \App\Models\Users)) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Registration failed. Please try again.',
                ], 500);
            }

            // Send verification email
            $emailSent = $this->emailVerificationService->sendVerificationEmail(
                $request->email,
                $verificationCode,
                $request->firstName
            );

            if (!$emailSent) {
                // If email fails, best-effort cleanup; handle both model and non-model cases
                try {
                    if ($user instanceof \App\Models\Users) {
                        // Delete by id
                        \App\Models\Users::where('id', $user->id)->delete();
                    } else {
                        // Fallback: delete by email if a row was created
                        \App\Models\Users::where('email', $request->email)->delete();
                    }
                } catch (\Throwable $e) {
                    // ignore cleanup errors
                }

                return response()->json([
                    'status' => 'error',
                    'message' => 'Failed to send verification email. Please try again.'
                ], 500);
            }

            // Resolve created user id robustly (in case repository returned a wrapped response previously)
            $createdUserId = ($user instanceof \App\Models\Users)
                ? $user->id
                : (\App\Models\Users::where('email', $request->email)->value('id'));

            return response()->json([
                'status' => 'success',
                'message' => 'Verification code sent to your email. Please check your inbox and enter the 6-digit code.',
                'userId' => $createdUserId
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
                // Increment attempts and optionally invalidate
                $user->verification_attempts = (int) ($user->verification_attempts ?? 0) + 1;
                $maxAttempts = (int) config('constants.OTP_MAX_ATTEMPTS', 5);
                if ($user->verification_attempts >= $maxAttempts) {
                    // Force expiration and reset attempts to avoid lock-in
                    $user->verification_expires_at = Carbon::now()->subSecond();
                }
                $user->save();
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
                'verification_expires_at' => null,
                'verification_attempts' => 0,
            ]);

            return response()->json([
                'status' => 'success',
                'message' => 'Account verified successfully!',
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

            // Enforce resend cooldown
            $cooldown = (int) config('constants.OTP_RESEND_COOLDOWN_SECONDS', 30);
            if ($user->last_verification_sent_at && Carbon::parse($user->last_verification_sent_at)->diffInSeconds(Carbon::now()) < $cooldown) {
                return response()->json([
                    'status' => 'error',
                    'message' => 'Please wait before requesting another code.'
                ], 429);
            }

            // Generate new verification code
            $verificationCode = $this->emailVerificationService->generateVerificationCode();
            $expiresAt = Carbon::now()->addSeconds((int) config('constants.OTP_EXPIRES_SECONDS', 300));

            // Update user with new verification code
            $user->update([
                'verification_code' => $verificationCode,
                'verification_expires_at' => $expiresAt,
                'verification_attempts' => 0,
                'last_verification_sent_at' => Carbon::now(),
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
