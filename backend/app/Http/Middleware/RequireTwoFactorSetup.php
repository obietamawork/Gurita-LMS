<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RequireTwoFactorSetup
{
    /**
     * Prevent privileged users from using a normal authenticated session until
     * the role-mandated two-factor setup has been confirmed.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (! $user || ! config('security.two_factor.enabled', false)) {
            return $next($request);
        }

        $requiredRoles = (array) config('security.two_factor.required_for_roles', []);
        if (! $user->hasAnyRole($requiredRoles) || $user->hasTwoFactorEnabled()) {
            return $next($request);
        }

        $setupRoutes = [
            'api/v1/profile/2fa/setup',
            'api/v1/profile/2fa/confirm',
        ];

        if (in_array(trim($request->path(), '/'), $setupRoutes, true)) {
            return $next($request);
        }

        // Step-up policy: authorization middleware remains authoritative for
        // reads. 2FA setup is required only before a privileged account mutates
        // state. This avoids a brittle endpoint allowlist that breaks whenever
        // a new dashboard or reference-data GET route is introduced.
        if ($request->isMethodSafe()) {
            return $next($request);
        }

        return response()->json([
            'success' => false,
            'message' => 'Aktifkan autentikasi dua faktor untuk menjalankan tindakan istimewa ini.',
            'code' => 'TWO_FACTOR_SETUP_REQUIRED',
            'error_code' => 'TWO_FACTOR_SETUP_REQUIRED',
        ], 403);
    }
}
