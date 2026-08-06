<?php

namespace App\Support;

use Symfony\Component\HttpFoundation\Cookie;

/**
 * Single source of truth for the httpOnly JWT cookie's name and flags, so the
 * code that sets/clears it (AuthController) and the code that reads it back
 * into the Authorization header (JwtCookieAuth) can never drift apart.
 *
 * SameSite=Strict is the CSRF defense here (deliberately, instead of wiring
 * up the unused Sanctum CSRF-cookie scaffolding): the app is same-origin in
 * both dev (Vite proxy) and production (single domain behind Traefik), so a
 * Strict cookie is never attached to a cross-site request in the first
 * place.
 */
class AuthCookie
{
    public const NAME = 'access_token';

    public static function issue(string $token, int $ttlMinutes): Cookie
    {
        return cookie(
            self::NAME,
            $token,
            $ttlMinutes,
            '/',
            null,
            app()->environment('production'),
            true,
            false,
            'strict',
        );
    }

    public static function forget(): Cookie
    {
        return cookie(
            self::NAME,
            '',
            -1,
            '/',
            null,
            app()->environment('production'),
            true,
            false,
            'strict',
        );
    }
}
