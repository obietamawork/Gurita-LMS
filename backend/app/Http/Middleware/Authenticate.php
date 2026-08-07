<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Contracts\Auth\Factory as Auth;
use Symfony\Component\HttpFoundation\Response;

class Authenticate
{
  /**
   * The authentication factory instance.
   */
  protected Auth $auth;

  /**
   * Create a new middleware instance.
   */
  public function __construct(Auth $auth)
  {
    $this->auth = $auth;
  }

  /**
   * Handle an incoming request.
   */
  public function handle(Request $request, Closure $next, ...$guards): Response
  {
    $this->authenticate($request, $guards);

    return $next($request);
  }

  /**
   * Determine if the user is logged in to any of the given guards.
   *
   * @throws \Illuminate\Auth\AuthenticationException
   */
  protected function authenticate(Request $request, array $guards): void
  {
    if (empty($guards)) {
      $guards = [null];
    }

    foreach ($guards as $guard) {
      if ($this->auth->guard($guard)->check()) {
        // ASVS V7.4.2: the JWT itself stays cryptographically valid until its
        // natural expiry even after an admin deactivates/bans the account, so
        // status must be re-checked against the live database on every
        // request, not just at login. The JWT guard re-resolves the user
        // from the database each request (no cross-request caching in
        // PHP-FPM), so this reads the current status, not a stale one.
        $user = $this->auth->guard($guard)->user();
        if ($user && $user->status !== 'active') {
          $this->unauthenticated($request, $guards);
          return;
        }

        $this->auth->shouldUse($guard);
        return;
      }
    }

    $this->unauthenticated($request, $guards);
  }

  /**
   * Handle an unauthenticated user.
   *
   * @throws \Illuminate\Auth\AuthenticationException
   */
  protected function unauthenticated(Request $request, array $guards): void
  {
    // For API requests, always return JSON response
    if ($request->is('api/*') || $request->expectsJson()) {
      throw new AuthenticationException(
        'Unauthenticated.',
        $guards
      );
    }

    throw new AuthenticationException(
      'Unauthenticated.',
      $guards,
      route('login')
    );
  }
}
