<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Hash;
use Carbon\Carbon;
use App\Support\Totp;

class TwoFactorController extends Controller
{
    public function status()
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['status' => 'error', 'message' => 'Unauthenticated'], 401);
        }

        return response()->json([
            'status' => 'success',
            'twoFactorEnabled' => (bool) ($user->twoFactorEnabled ?? false),
            'twoFactorConfigured' => (bool) ($user->two_factor_secret !== null),
            'twoFactorConfirmedAt' => $user->two_factor_confirmed_at,
        ]);
    }

    public function setup(Request $request)
    {
        $user = Auth::user();
        if (!$user) {
            return response()->json(['status' => 'error', 'message' => 'Unauthenticated'], 401);
        }

        $secret = Totp::generateSecret(20);
        $label = $user->email ?? $user->userName ?? 'User';
        $issuer = config('app.name', 'Application');
        $otpauthUrl = Totp::getOtpauthUrl($issuer, $label, $secret);

        // Store encrypted secret; do not enable until confirmed
        try {
            $user->two_factor_secret = Crypt::encryptString($secret);
            $user->two_factor_confirmed_at = null;
            $user->twoFactorEnabled = false;
            $user->save();
        } catch (\Throwable $e) {
            return response()->json(['status' => 'error', 'message' => 'Failed to persist 2FA secret'], 500);
        }

        return response()->json([
            'status' => 'success',
            'secret' => $secret,
            'otpauthUrl' => $otpauthUrl,
            'issuer' => $issuer,
            'label' => $label,
        ]);
    }

    public function enable(Request $request)
    {
        $request->validate([
            'code' => 'required|digits:6',
        ]);

        $user = Auth::user();
        if (!$user || !$user->two_factor_secret) {
            return response()->json(['status' => 'error', 'message' => '2FA not initialized'], 400);
        }

        try {
            $secret = Crypt::decryptString($user->two_factor_secret);
        } catch (\Throwable $e) {
            return response()->json(['status' => 'error', 'message' => 'Invalid 2FA secret'], 500);
        }

        if (!Totp::verifyCode($secret, $request->input('code'))) {
            return response()->json(['status' => 'error', 'message' => 'Invalid verification code'], 400);
        }

        $user->twoFactorEnabled = true;
        $user->two_factor_confirmed_at = Carbon::now();
        $user->save();

        return response()->json(['status' => 'success', 'message' => 'Two-factor authentication enabled']);
    }

    public function disable(Request $request)
    {
        $request->validate([
            'password' => 'required|string',
        ]);

        $user = Auth::user();
        if (!$user) {
            return response()->json(['status' => 'error', 'message' => 'Unauthenticated'], 401);
        }

        if (!Hash::check($request->input('password'), $user->password)) {
            return response()->json(['status' => 'error', 'message' => 'Invalid password'], 403);
        }

        $user->twoFactorEnabled = false;
        $user->two_factor_secret = null;
        $user->two_factor_confirmed_at = null;
        $user->save();

        return response()->json(['status' => 'success', 'message' => 'Two-factor authentication disabled']);
    }
}


