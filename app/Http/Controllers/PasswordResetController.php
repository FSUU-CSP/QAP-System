<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Carbon\Carbon;
use App\Models\Users;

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
            Mail::send('emails.password_reset', ['resetLink' => $resetLink], function ($message) use ($request) {
                $message->to($request->email)
                        ->subject('Reset your password')
                        ->from(config('mail.from.address'), config('mail.from.name'));
            });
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
}


