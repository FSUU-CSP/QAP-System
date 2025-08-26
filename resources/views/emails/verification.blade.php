<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Email Verification - URIOS Document Management System</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
        }
        .header {
            background-color: #1e40af;
            color: white;
            padding: 20px;
            text-align: center;
            border-radius: 8px 8px 0 0;
        }
        .content {
            background-color: #f8fafc;
            padding: 30px;
            border-radius: 0 0 8px 8px;
            border: 1px solid #e2e8f0;
        }
        .verification-code {
            background-color: #1e40af;
            color: white;
            font-size: 32px;
            font-weight: bold;
            text-align: center;
            padding: 20px;
            margin: 20px 0;
            border-radius: 8px;
            letter-spacing: 8px;
        }
        .footer {
            text-align: center;
            margin-top: 30px;
            color: #64748b;
            font-size: 14px;
        }
        .warning {
            background-color: #fef3c7;
            border: 1px solid #f59e0b;
            color: #92400e;
            padding: 15px;
            border-radius: 6px;
            margin: 20px 0;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>URIOS Document Management System</h1>
        <p>Email Verification Required</p>
    </div>
    
    <div class="content">
        <p>Hello <strong>{{ $firstName }}</strong>,</p>
        
        <p>Thank you for registering with the URIOS Document Management System. To complete your registration, please use the verification code below:</p>
        
        <div class="verification-code">
            {{ $verificationCode }}
        </div>
        
        <p><strong>Important:</strong></p>
        <ul>
            <li>This verification code will expire in <strong>120 seconds</strong> (at {{ $expiresAt }})</li>
            <li>Enter this code in the verification form to complete your registration</li>
            <li>If you didn't request this code, please ignore this email</li>
        </ul>
        
        <div class="warning">
            <strong>Note:</strong> After email verification, your account will be reviewed by an administrator before you can access the system.
        </div>
        
        <p>If you have any questions, please contact your system administrator.</p>
        
        <p>Best regards,<br>
        URIOS Document Management System Team</p>
    </div>
    
    <div class="footer">
        <p>This is an automated message. Please do not reply to this email.</p>
        <p>&copy; {{ date('Y') }} URIOS. All rights reserved.</p>
    </div>
</body>
</html>
