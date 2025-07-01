<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;

use Exception;

class HasToken
{
    /**
     * Handle an incoming request.
     *
     * @param  \Illuminate\Http\Request  $request
     * @param  \Closure(\Illuminate\Http\Request): (\Illuminate\Http\Response|\Illuminate\Http\RedirectResponse)  $next
     * @return \Illuminate\Http\Response|\Illuminate\Http\RedirectResponse
     */
    public function handle($request, Closure $next, ...$claims)
    {
        \Log::info('HasToken middleware called', [
            'claims_required' => $claims,
            'request_url' => $request->url(),
            'request_method' => $request->method()
        ]);

        try {
            $checkClaim = Auth::parseToken()->getPayload()->get('claims');
            \Log::info('JWT claims parsed', [
                'user_claims' => $checkClaim
            ]);
        } catch (Exception $e) {
            \Log::error('JWT token parsing failed', [
                'error' => $e->getMessage(),
                'request_url' => $request->url()
            ]);
            return response(['Token parsing failed'], 401);
        }

        $isClaim = false;
        foreach ($claims as $claimValue) {
            if (in_array($claimValue, $checkClaim) == 1) {
                $isClaim = true;
                break;
            }
        }
        
        \Log::info('Claim check result', [
            'has_required_claim' => $isClaim,
            'required_claims' => $claims,
            'user_claims' => $checkClaim
        ]);

        if ($isClaim == false) {
            \Log::warning('Unauthorized access - missing required claims', [
                'required_claims' => $claims,
                'user_claims' => $checkClaim
            ]);
            return response(['Unauthorized Access'], 403);
        }

        return $next($request);
    }
}
