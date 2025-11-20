<?php

namespace App\Repositories\Implementation;


use App\Models\EmailSMTPSettings;
use App\Repositories\Implementation\BaseRepository;
use App\Repositories\Contracts\EmailSMTPSettingRepositoryInterface;
use PHPMailer\PHPMailer\PHPMailer;
use Illuminate\Support\Facades\Log;
// Optional Gmail API for HTTPS-based sending (avoids blocked SMTP)
use Google\Client as GoogleClient;
use Google\Service\Gmail as GoogleGmail;
use Google\Service\Gmail\Message as GmailMessage;



class EmailSMTPSettingRepository extends BaseRepository implements EmailSMTPSettingRepositoryInterface
{

    /**
     * @var Model
     */
    protected $model;

    /**
     * BaseRepository constructor.
     *
     * @param Model $model
     */
    public static function model()
    {
        return EmailSMTPSettings::class;
    }

    public function createEmailSMTP($attribute)
    {
        $isTested = $this->testEmail($attribute);

        if (!$isTested) {
            return response()->json(['Message' => 'Not able to send the Test email please review your SMTP Settings.'], 409);
        }

        if ($attribute['isDefault'] == 1) {

            $defaultEmailSMTPSettings = EmailSMTPSettings::where('isDefault', '=', 1)->get();

            foreach ($defaultEmailSMTPSettings as $defaultEmailSMTPSetting) {
                $defaultEmailSMTPSetting->isDefault = false;
                $defaultEmailSMTPSetting->save();
            }
        }

        $model = $this->model->newInstance($attribute);

        $model->save();
        $this->resetModel();
        $result = $this->parseResult($model);
        return response($result, 201);
    }

    public function updateEmailSMTP($request, $id)
    {
        $entityExist = $this->model->findOrFail($id);

        $isTested = $this->testEmail($request);

        if (!$isTested) {
            return response()->json(['Message' => 'Not able to send the Test email please review your SMTP Settings.'], 409);
        }

        // remove other as default
        if ($request->isDefault == 1) {
            $defaultEmailSMTPSettings = EmailSMTPSettings::where('isDefault', '=', 1)->get();

            foreach ($defaultEmailSMTPSettings as $defaultEmailSMTPSetting) {
                if ($defaultEmailSMTPSetting->id != $id) {
                    $defaultEmailSMTPSetting->isDefault = false;
                    $defaultEmailSMTPSetting->save();
                }
            }
        }


        $entityExist->isDefault = $request->isDefault  == 1 ? true : false;;
        $entityExist->encryption = $request->encryption;
        $entityExist->fromName = $request->fromName;
        $entityExist->host = $request->host;
        $entityExist->port = $request->port;
        $entityExist->userName = $request->userName;
        $entityExist->password = $request->password;

        $entityExist->save();
        $result = $this->parseResult($entityExist);

        return response()->json($result, 200);
    }

    private function testEmail($attribute)
    {
        try {
            // If configured to use Gmail API, test by sending via Gmail API (no SMTP port required)
            $defaultMailer = config('mail.default', 'smtp');
            if ($defaultMailer === 'gmail-api') {
                try {
                    Log::info('EmailSMTPSettingRepository: Testing email via Gmail API', [
                        'to' => $attribute['userName']
                    ]);
                    $fromEmail = $attribute['userName'] ?? config('mail.from.address');
                    $fromName = $attribute['fromName'] ?? config('mail.from.name', 'URIOS DMS');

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
                    Log::info('Gmail API test token presence', [
                        'has_access_token' => (bool) ($accessToken['access_token'] ?? null),
                        'has_refresh_token' => (bool) ($accessToken['refresh_token'] ?? null),
                    ]);
                    $gmail = new GoogleGmail($client);
                    $rawMessageString =
                        "From: {$fromName} <{$fromEmail}>\r\n" .
                        "To: <{$attribute['userName']}>\r\n" .
                        "Subject: Account Configuration Test\r\n" .
                        "MIME-Version: 1.0\r\n" .
                        "Content-Type: text/html; charset=utf-8\r\n\r\n" .
                        'Account Configuration Test';
                    $raw = rtrim(strtr(base64_encode($rawMessageString), '+/', '-_'), '=');
                    $message = new GmailMessage();
                    $message->setRaw($raw);
                    $resp = $gmail->users_messages->send('me', $message);
                    $msgId = method_exists($resp, 'getId') ? $resp->getId() : null;
                    Log::info('EmailSMTPSettingRepository: Gmail API test email sent successfully', ['message_id' => $msgId]);
                    return true;
                } catch (\Throwable $t) {
                    Log::error('Gmail API test email failed: ' . $t->getMessage());
                    // fall through to SMTP test below
                }
            }

            Log::info('EmailSMTPSettingRepository: Testing email via SMTP', [
                'to' => $attribute['userName'],
                'host' => $attribute['host'],
                'port' => $attribute['port'],
                'encryption' => $attribute['encryption']
            ]);
            $mail = new  PHPMailer();
            $mail->isSMTP();
            $mail->Timeout = 20; // prevent long Cloudflare 524 timeouts on blocked SMTP
            $mail->Host       = $attribute['host'];
            $mail->SMTPAuth   = true;
            $mail->Username   = $attribute['userName'];
            $mail->Password   = $attribute['password'];
            $mail->SMTPSecure = $attribute['encryption'];
            $mail->Port       = $attribute['port'];
            $mail->addAddress($attribute['userName']);
            $mail->setFrom($attribute['userName'], $attribute['fromName']);
            $mail->isHTML(true);
            $mail->CharSet = 'UTF-8';
            $mail->Subject = 'Account Configuration Test';
            $mail->Body    = 'Account Configuration Test';
            $mail->AltBody = 'Account Configuration Test';
            $mail->Sendmail   = '/usr/sbin/sendmail -bs';
            $mail->send();
        } catch (\Throwable $th) {
            return false;
        }
        return true;
    }
}
