<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Password Reset</title>
    <style>
        .btn { background:#6366f1; color:#fff; padding:10px 16px; text-decoration:none; border-radius:6px; }
    </style>
    </head>
<body>
    <p>You requested to reset your password.</p>
    <p>Click the button below to set a new password:</p>
    <p><a class="btn" href="{{ $resetLink }}">Reset Password</a></p>
    <p>If you did not request this, please ignore this email.</p>
</body>
</html>


