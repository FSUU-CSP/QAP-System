<?php

return [
    'APP_VERSION' => '2.0.3',

    // Authentication security settings
    // Max consecutive failed logins before lockout
    'LOCKOUT_MAX_ATTEMPTS' => env('LOCKOUT_MAX_ATTEMPTS', 5),
    // Lockout duration in minutes
    'LOCKOUT_DURATION_MINUTES' => env('LOCKOUT_DURATION_MINUTES', 15),

    // OTP / Email verification settings
    'OTP_EXPIRES_SECONDS' => env('OTP_EXPIRES_SECONDS', 300), // 5 minutes
    'OTP_RESEND_COOLDOWN_SECONDS' => env('OTP_RESEND_COOLDOWN_SECONDS', 30),
    'OTP_MAX_ATTEMPTS' => env('OTP_MAX_ATTEMPTS', 5),

    // Allowed registration email domains (comma-separated)
    'ALLOWED_REG_EMAIL_DOMAINS' => env('ALLOWED_REG_EMAIL_DOMAINS', 'urios.edu.ph'),

    // Whether to allow direct auth/register endpoint (bypasses email verification)
    'ALLOW_DIRECT_REGISTER' => env('ALLOW_DIRECT_REGISTER', false),
];
