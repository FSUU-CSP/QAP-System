<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Carbon\Carbon;
use App\Models\Users;
use Illuminate\Support\Facades\Log;
// Optional Gmail API support (guarded by runtime checks)
use Google\Client as GoogleClient;
use Google\Service\Gmail as GoogleGmail;
use Google\Service\Gmail\Message as GmailMessage;

class PasswordResetController extends Controller
{
    /**
     * Handle forgot password: create token and email link
     */
    public function forgot(Request $request)
    {
        $request->validate(['email' => 'required|email']);

        // Custom message if email does not exist
        $user = Users::where('email', $request->email)->first();
        if (! $user) {
            return response()->json([
                'status' => 'error',
                'message' => 'Email does not exist in the system.',
            ], 404);
        }

        $token = Str::random(64);

        DB::table('password_reset_tokens')->updateOrInsert(
            ['email' => $request->email],
            ['token' => Hash::make($token), 'created_at' => Carbon::now()]
        );

        // Bridge page will broadcast token to the app and close itself
        $resetLink = url('/password-reset-bridge?token=' . $token . '&email=' . urlencode($request->email));

        try {
            $subject = 'Reset your password';
            if (env('MAIL_MAILER') === 'gmail-api') {
                try {
                    $html = view('emails.password_reset', ['resetLink' => $resetLink])->render();
                    $this->sendViaGmailApi($request->email, $subject, $html);
                } catch (\Throwable $gmailError) {
                    Log::error('Failed sending reset email via Gmail API: ' . $gmailError->getMessage());
                    // Fallback to log mailer to unblock flow
                    Mail::mailer('log')->send('emails.password_reset', ['resetLink' => $resetLink], function ($message) use ($request, $subject) {
                        $message->to($request->email)
                                ->subject($subject)
                                ->from(config('mail.from.address'), config('mail.from.name'));
                    });
                }
            } else {
                Mail::send('emails.password_reset', ['resetLink' => $resetLink], function ($message) use ($request, $subject) {
                    $message->to($request->email)
                            ->subject($subject)
                            ->from(config('mail.from.address'), config('mail.from.name'));
                });
            }
        } catch (\Throwable $e) {
            \Log::error('Failed sending reset email: ' . $e->getMessage());
            return response()->json(['status' => 'error', 'message' => 'Failed to send email'], 500);
        }

        return response()->json(['status' => 'success']);
    }

    /**
     * Handle reset password with token
     */
    public function reset(Request $request)
    {
        $request->validate([
            'email' => 'required|email|exists:users,email',
            'token' => 'required',
            'password' => 'required|min:6|confirmed',
        ]);

        $record = DB::table('password_reset_tokens')->where('email', $request->email)->first();
        if (!$record || !Hash::check($request->token, $record->token)) {
            return response()->json(['status' => 'error', 'message' => 'Invalid or expired token'], 422);
        }

        Users::where('email', $request->email)->update(['password' => Hash::make($request->password)]);
        DB::table('password_reset_tokens')->where('email', $request->email)->delete();

        return response()->json(['status' => 'success']);
    }

    /**
     * Send HTML email through Gmail API (no SMTP). Throws on failure.
     */
    private function sendViaGmailApi(string $toEmail, string $subject, string $htmlBody): void
    {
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
    }
}


