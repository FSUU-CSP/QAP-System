<?php

namespace App\Repositories\Implementation;

use App\Repositories\Contracts\EmailRepositoryInterface;
use App\Models\EmailSMTPSettings;
use PHPMailer\PHPMailer\PHPMailer;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Log;
// Optional Gmail API (HTTPS) - only used when MAIL_MAILER=gmail-api
use Google\Client as GoogleClient;
use Google\Service\Gmail as GoogleGmail;
use Google\Service\Gmail\Message as GmailMessage;

//use Your Model

/**
 * Class ActionsRepository.
 */
class EmailRepository  implements EmailRepositoryInterface
{

    public function sendEmail($attribute)
    {
        // If configured to use Gmail API, try it first to avoid outbound SMTP restrictions on servers
        $defaultMailer = config('mail.default', 'smtp');
        Log::info('EmailRepository: effective mail.default', ['default' => $defaultMailer]);
        if ($defaultMailer === 'gmail-api') {
            try {
                $sent = $this->sendViaGmailApi(
                    $attribute['to_address'],
                    $attribute['subject'],
                    $attribute['message']
                );
                if ($sent) {
                    Log::info('EmailRepository: Sent email via Gmail API', [
                        'to' => $attribute['to_address'],
                        'subject' => $attribute['subject']
                    ]);
                    return;
                }
                Log::warning('Gmail API send failed in EmailRepository, falling back to SMTP settings.');
            } catch (\Throwable $t) {
                Log::error('Gmail API exception (EmailRepository): ' . $t->getMessage());
                // fall through to SMTP
            }
        }

        $smtpSettings = EmailSMTPSettings::where('isDefault', 1)->first();

        if ($smtpSettings) {
            Log::info('EmailRepository: Sending email via SMTP', [
                'to' => $attribute['to_address'],
                'host' => $smtpSettings['host'],
                'port' => $smtpSettings['port'],
                'encryption' => $smtpSettings['encryption']
            ]);
            $mail = new  PHPMailer();
            $mail->isSMTP();
            // Reduce hang time on restricted hosts (Cloudflare 524 otherwise)
            $mail->Timeout = 20; // seconds
            $mail->Host       = $smtpSettings['host'];
            $mail->SMTPAuth   = true;
            $mail->Username   = $smtpSettings['userName'];
            $mail->Password   = $smtpSettings['password'];
            $mail->SMTPSecure = $smtpSettings['encryption'];
            $mail->Port       = $smtpSettings['port'];
            $mail->addAddress($attribute['to_address']);
            $mail->setFrom($smtpSettings['userName'], $smtpSettings['fromName']);
            $mail->isHTML(true);
            $mail->CharSet = 'UTF-8';
            $mail->Subject = $attribute['subject'];
            $mail->Body    = $attribute['message'];
            $mail->AltBody = $attribute['message'];
            $mail->Sendmail   = '/usr/sbin/sendmail -bs';

            if ($attribute['path'] != null) {
                $file_contents = Storage::disk($attribute['location'])->get($attribute['doc_url']);
                $mail->addStringAttachment($file_contents, $attribute['file_name']);
            }
            $mail->send();
        }

        // if ($mail) {
        //     $config = array(
        //         'driver'     => 'smtp',
        //         'host'       => $mail->host,
        //         'port'       => $mail->port,
        //         'from'       => array('address' => $mail->userName, 'name' => $mail->userName),
        //         'encryption' => $mail->isEnableSSL ? 'ssl' : '',
        //         'username'   => $mail->userName,
        //         'password'   => $mail->password,
        //         'sendmail'   => '/usr/sbin/sendmail -bs',
        //         'pretend'    => false,
        //     );
        //     Config::set(
        //         'mail',
        //         $config
        //     );

        //     Mail::send([], [], function ($message) use ($attribute, $mail) {
        //         $message
        //             ->from($mail->userName)
        //             ->to($attribute['to_address'])
        //             ->subject($attribute['subject'])
        //             ->html($attribute['message']);

        //         if ($attribute['path'] != null) {
        //             $message->attach(
        //                 $attribute['path'],
        //                 array(
        //                     'as' => $attribute['file_name'], // If you want you can chnage original name to custom name
        //                     'mime' => $attribute['mime_type']
        //                 )
        //             );
        //         }
        //     });
        // }
    }

    /**
     * Send an email using Gmail API (no SMTP). Returns true on success.
     */
    private function sendViaGmailApi(string $toEmail, string $subject, string $htmlBody): bool
    {
        try {
            $fromEmail = config('mail.from.address', env('MAIL_FROM_ADDRESS'));
            $fromName = config('mail.from.name', env('MAIL_FROM_NAME', 'URIOS DMS'));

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
            // Log presence of tokens (not values) to help diagnose missing credentials
            Log::info('Gmail API token presence', [
                'has_access_token' => (bool) ($accessToken['access_token'] ?? null),
                'has_refresh_token' => (bool) ($accessToken['refresh_token'] ?? null),
            ]);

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
            $resp = $gmail->users_messages->send('me', $message);
            $msgId = method_exists($resp, 'getId') ? $resp->getId() : null;
            Log::info('Gmail API: message sent', ['to' => $toEmail, 'message_id' => $msgId]);
            return true;
        } catch (\Throwable $t) {
            Log::error('Gmail API send failed (EmailRepository): ' . $t->getMessage());
            return false;
        }
    }
}
