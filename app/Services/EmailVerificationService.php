<?php

namespace App\Services;

use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Carbon\Carbon;
// Optional Gmail API support. Safe even if package is missing because we guard usage.
use Google\Client as GoogleClient;
use Google\Service\Gmail as GoogleGmail;
use Google\Service\Gmail\Message as GmailMessage;

class EmailVerificationService
{
    /**
     * Generate a 6-digit verification code
     */
    public function generateVerificationCode(): string
    {
        return str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    }

    /**
     * Send verification email with OTP
     */
    public function sendVerificationEmail(string $email, string $verificationCode, string $firstName): bool
    {
        try {
            $expiresInSeconds = (int) config('constants.OTP_EXPIRES_SECONDS', 300);
            $subject = 'URIOS Document Management System - Email Verification';
            $viewData = [
                'verificationCode' => $verificationCode,
                'firstName' => $firstName,
                'expiresAt' => Carbon::now()->addSeconds($expiresInSeconds)->format('H:i:s'),
            ];

            // If configured to use Gmail API, attempt HTTPS-based send (no SMTP required)
            if (env('MAIL_MAILER') === 'gmail-api') {
                try {
                    $html = view('emails.verification', $viewData)->render();
                    $sent = $this->sendViaGmailApi($email, $subject, $html);
                    if ($sent) {
                        return true;
                    }
                    Log::warning('Gmail API send failed, falling back to default/log mailers');
                } catch (\Throwable $gmailError) {
                    Log::error('Gmail API exception: ' . $gmailError->getMessage());
                    // continue to default/log fallback below
                }
            }

            // Try the configured default mailer first
            Mail::send('emails.verification', $viewData, function ($message) use ($email, $subject) {
                $message->to($email)
                        ->subject($subject)
                        ->from(config('mail.from.address'), config('mail.from.name'));
            });
            return true; // sent successfully via default mailer
        } catch (\Exception $e) {
            Log::error('Failed to send verification email: ' . $e->getMessage());
            // Fallback: attempt to log the email so the code is still available in logs
            try {
                Log::warning('Falling back to log mailer for verification email.');
                Mail::mailer('log')->send('emails.verification', [
                    'verificationCode' => $verificationCode,
                    'firstName' => $firstName,
                    'expiresAt' => Carbon::now()->addSeconds((int) config('constants.OTP_EXPIRES_SECONDS', 300))->format('H:i:s'),
                ], function ($message) use ($email, $subject) {
                    $message->to($email)
                            ->subject($subject . ' (LOG FALLBACK)')
                            ->from(config('mail.from.address'), config('mail.from.name'));
                });
                return true; // treat fallback as success to unblock signup flow
            } catch (\Throwable $fallbackError) {
                Log::error('Verification email fallback to log mailer failed: ' . $fallbackError->getMessage());
                return false;
            }
        }
    }

    /**
     * Send an email using Gmail API (no SMTP).
     * Returns true on success, false on failure.
     */
    private function sendViaGmailApi(string $toEmail, string $subject, string $htmlBody): bool
    {
        try {
            $fromEmail = config('mail.from.address');
            $fromName = config('mail.from.name');

            $client = new GoogleClient();
            $client->setClientId(env('GMAIL_CLIENT_ID'));
            $client->setClientSecret(env('GMAIL_CLIENT_SECRET'));
            $client->setAccessType('offline');
            $client->setScopes(['https://www.googleapis.com/auth/gmail.send']);
            $client->setRedirectUri(env('GMAIL_REDIRECT_URI', 'urn:ietf:wg:oauth:2.0:oob'));

            $accessToken = [];
            if (env('GMAIL_ACCESS_TOKEN')) {
                $accessToken['access_token'] = env('GMAIL_ACCESS_TOKEN');
            }
            if (env('GMAIL_REFRESH_TOKEN')) {
                $accessToken['refresh_token'] = env('GMAIL_REFRESH_TOKEN');
            }
            if (!empty($accessToken)) {
                $client->setAccessToken($accessToken);
            }

            if ($client->isAccessTokenExpired() && $client->getRefreshToken()) {
                $client->fetchAccessTokenWithRefreshToken($client->getRefreshToken());
            }

            $gmail = new GoogleGmail($client);
            $rawMessageString =
                "From: {$fromName} <{$fromEmail}>\r\n" .
                "To: <{$toEmail}>\r\n" .
                "Subject: {$subject}\r\n" .
                "MIME-Version: 1.0\r\n" .
                "Content-Type: text/html; charset=utf-8\r\n\r\n" .
                $htmlBody;
            $raw = rtrim(strtr(base64_encode($rawMessageString), '+/', '-_'), '=');
            $message = new GmailMessage();
            $message->setRaw($raw);
            $gmail->users_messages->send('me', $message);
            return true;
        } catch (\Throwable $t) {
            Log::error('Gmail API send failed: ' . $t->getMessage());
            return false;
        }
    }

    /**
     * Allowed registration email domains (from env/constants).
     */
    public function allowedDomains(): array
    {
        $csv = (string) config('constants.ALLOWED_REG_EMAIL_DOMAINS', 'urios.edu.ph');
        return array_values(array_filter(array_map(function ($d) {
            return strtolower(trim($d));
        }, explode(',', $csv))));
    }

    /**
     * Validate email domain against allowed list.
     */
    public function validateEmailDomain(string $email): bool
    {
        $domain = strtolower(substr(strrchr($email, "@"), 1));
        return in_array($domain, $this->allowedDomains(), true);
    }

    /**
     * Check if verification code is expired
     */
    public function isVerificationCodeExpired(string $expiresAt): bool
    {
        return Carbon::parse($expiresAt)->isPast();
    }
}
