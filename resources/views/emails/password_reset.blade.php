<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Password Reset</title>
  </head>
  <body style="margin:0;padding:0;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#111827;">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f5f7fb;">
      <tr>
        <td align="center" style="padding:24px;">
          <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:600px;background:#ffffff;border-radius:12px;box-shadow:0 6px 24px rgba(17,24,39,0.08);overflow:hidden;">
            <tr>
              <td style="padding:24px 24px 0 24px;background:#14238A;">
                <h1 style="margin:0;font-size:20px;line-height:28px;color:#ffffff;">Reset your password</h1>
              </td>
            </tr>
            <tr>
              <td style="padding:24px 24px 8px 24px;">
                <p style="margin:0 0 12px 0;font-size:14px;line-height:20px;color:#374151;">
                  We received a request to reset your password. Click the button below to create a new one.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:0 24px 16px 24px;" align="center">
                <a href="{{ $resetLink }}" style="display:inline-block;background:#3572EF;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-weight:600;font-size:14px;">
                  Reset Password
                </a>
              </td>
            </tr>
            <tr>
              <td style="padding:0 24px 24px 24px;">
                <p style="margin:0 0 8px 0;font-size:12px;line-height:18px;color:#6b7280;">
                  If the button doesn’t work, copy and paste this link into your browser:
                </p>
                <p style="word-break:break-all;margin:0 0 16px 0;">
                  <a href="{{ $resetLink }}" style="color:#3572EF;text-decoration:underline;font-size:12px;">{{ $resetLink }}</a>
                </p>
                <p style="margin:0 0 24px 0;font-size:12px;line-height:18px;color:#6b7280;">
                  If you didn’t request a password reset, you can safely ignore this email.
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 24px;background:#f9fafb;border-top:1px solid #e5e7eb;">
                <p style="margin:0;font-size:12px;color:#9ca3af;">&copy; {{ date('Y') }} URIOS DMS</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>


