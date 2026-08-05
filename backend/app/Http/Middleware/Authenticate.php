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
