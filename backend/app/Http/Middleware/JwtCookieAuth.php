<?php

namespace App\Http\Middleware;

use App\Support\AuthCookie;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Lets the JWT guard keep reading Authorization: Bearer as usual while the
 * actual token travels as an httpOnly cookie, not JS-readable storage. Runs
 * before route-level auth so tymon/jwt-auth's default header parser never
 * has to change.
 */
class JwtCookieAuth
{
    public function handle(Request $request, Closure $next): Response
    {
        if (!$request->headers->has('Authorization')) {
            $token = $request->cookie(AuthCookie::NAME);
            if ($token) {
                $request->headers->set('Authorization', 'Bearer ' . $token);
            }
        }

        return $next($request);
    }
}
