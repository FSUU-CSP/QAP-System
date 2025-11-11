<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use App\Models\Users;

class EnsureActiveSession
{
    /**
     * Handle an incoming request.
     *
     * Reject the request if the JWT's session id (sid) does not match
     * the user's current_session_id stored in the database. This enforces
     * a single active session per user across browsers/devices.
     */
    public function handle(Request $request, Closure $next)
    {
        try {
            $payload = Auth::parseToken()->getPayload();
            $userId = $payload->get('userId');
            $tokenSid = $payload->get('sid');
        } catch (\Throwable $e) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        if (!$userId || !$tokenSid) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $user = Users::find($userId);
        if (!$user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        // If the stored session id does not match token's sid, revoke access
        if (!is_string($user->current_session_id) || $user->current_session_id !== $tokenSid) {
            return response()->json(['message' => 'SESSION_REVOKED'], 401);
        }

        return $next($request);
    }
}


