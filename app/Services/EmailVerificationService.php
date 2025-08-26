<?php

namespace App\Services;

use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Carbon\Carbon;

class EmailVerificationService
{
    /**
     * Generate a 6-digit verification code
     */
    public function generateVerificationCode(): string
    {
        return str_pad(rand(0, 999999), 6, '0', STR_PAD_LEFT);
    }

    /**
     * Send verification email with OTP
     */
    public function sendVerificationEmail(string $email, string $verificationCode, string $firstName): bool
    {
        try {
            Mail::send('emails.verification', [
                'verificationCode' => $verificationCode,
                'firstName' => $firstName,
                'expiresAt' => Carbon::now()->addSeconds(120)->format('H:i:s')
            ], function ($message) use ($email, $firstName) {
                $message->to($email)
                        ->subject('URIOS Document Management System - Email Verification')
                        ->from(config('mail.from.address'), config('mail.from.name'));
            });

            return true;
        } catch (\Exception $e) {
            \Log::error('Failed to send verification email: ' . $e->getMessage());
            return false;
        }
    }

    /**
     * Validate email domain (@urios.edu.ph only)
     */
    public function validateEmailDomain(string $email): bool
    {
        $domain = strtolower(substr(strrchr($email, "@"), 1));
        return $domain === 'urios.edu.ph';
    }

    /**
     * Check if verification code is expired
     */
    public function isVerificationCodeExpired(string $expiresAt): bool
    {
        return Carbon::parse($expiresAt)->isPast();
    }
}
