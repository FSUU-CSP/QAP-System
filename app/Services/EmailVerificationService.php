<?php

namespace App\Services;

use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Carbon\Carbon;
use Google\Client as GoogleClient;
use Google\Service\Gmail as GoogleGmail;
use Google\Service\Gmail\Message as GmailMessage;

class EmailVerificationService
{
    public function generateVerificationCode(): string
    {
        return str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    }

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

            if (config('mail.default', 'smtp') === 'gmail-api') {
                try {
                    $html = view('emails.verification', $viewData)->render();
                    $sent = $this->sendViaGmailApi($email, $subject, $html);
                    if ($sent) {
                        return true;
                    }
                    Log::warning('Gmail API send failed, falling back to default/log mailers');
                } catch (\Throwable $gmailError) {
                    Log::error('Gmail API exception: ' . $gmailError->getMessage());
                }
            }

            Mail::send('emails.verification', $viewData, function ($message) use ($email, $subject) {
                $message->to($email)
                        ->subject($subject)
                        ->from(config('mail.from.address'), config('mail.from.name'));
            });
            return true; 
        } catch (\Exception $e) {
            Log::error('Failed to send verification email: ' . $e->getMessage());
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
                return true; 
            } catch (\Throwable $fallbackError) {
                Log::error('Verification email fallback to log mailer failed: ' . $fallbackError->getMessage());
                return false;
            }
        }
    }

    private function sendViaGmailApi(string $toEmail, string $subject, string $htmlBody): bool
    {
        try {
            $fromEmail = config('mail.from.address');
            $fromName = config('mail.from.name');

            $client = new GoogleClient();
            $client->setClientId(config('services.gmail.client_id'));
            $client->setClientSecret(config('services.gmail.client_secret'));
            $client->setAccessType('offline');
            $client->setScopes(['https://www.googleapis.com/auth/gmail.send']);
            $client->setRedirectUri(config('services.gmail.redirect_uri', 'urn:ietf:wg:oauth:2.0:oob'));

            $accessToken = [];
            if (config('services.gmail.access_token')) {
                $accessToken['access_token'] = config('services.gmail.access_token');
            }
            if (config('services.gmail.refresh_token')) {
                $accessToken['refresh_token'] = config('services.gmail.refresh_token');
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

    public function allowedDomains(): array
    {
        $csv = (string) config('constants.ALLOWED_REG_EMAIL_DOMAINS', 'urios.edu.ph');
        return array_values(array_filter(array_map(function ($d) {
            return strtolower(trim($d));
        }, explode(',', $csv))));
    }

    public function validateEmailDomain(string $email): bool
    {
        $domain = strtolower(substr(strrchr($email, "@"), 1));
        return in_array($domain, $this->allowedDomains(), true);
    }

    public function isVerificationCodeExpired(string $expiresAt): bool
    {
        return Carbon::parse($expiresAt)->isPast();
    }
}
