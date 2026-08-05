<?php

namespace Tests\Feature\Security;

use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class RouteAuthorizationMatrixTest extends TestCase
{
  private function findRoute(string $uri, string $method)
  {
    return collect(Route::getRoutes())->first(function ($r) use ($uri, $method) {
      return trim($r->uri(), '/') === $uri && in_array(strtoupper($method), $r->methods(), true);
    });
  }

  public function test_sensitive_route_prefixes_require_auth_middleware(): void
  {
    $prefixes = [
      'api/v1/admin',
      'api/v1/auditor',
      'api/v1/audit',
      'api/v1/teacher',
      'api/v1/profile',
      'api/v1/ai/requests',
      'api/v1/ai/chat/history',
    ];

    $publicAllowlist = [
      'api/health',
      'api/v1/auth/login',
      'api/v1/auth/2fa/verify',
      'api/v1/courses',
    ];

    $failures = [];

    foreach (Route::getRoutes() as $route) {
      $uri = trim($route->uri(), '/');

      if (in_array($uri, $publicAllowlist, true) || str_starts_with($uri, 'api/v1/courses/')) {
        continue;
      }

      $isSensitive = false;
      foreach ($prefixes as $prefix) {
        if (str_starts_with($uri, $prefix)) {
          $isSensitive = true;
          break;
        }
      }

      if (!$isSensitive) {
        continue;
      }

      $middleware = $route->gatherMiddleware();
      $hasAuth = collect($middleware)->contains(fn($m) => str_contains($m, 'auth:api') || $m === 'auth');

      if (!$hasAuth) {
        $failures[] = sprintf('[%s] %s missing auth middleware (%s)', implode(',', $route->methods()), $uri, implode(', ', $middleware));
      }
    }

    $this->assertEmpty($failures, "\n" . implode("\n", $failures));
  }

  public function test_two_factor_verification_route_is_throttled(): void
  {
    $route = $this->findRoute('api/v1/auth/2fa/verify', 'POST');

    $this->assertNotNull($route, '2FA verify route is missing');

    $middleware = $route->gatherMiddleware();
    $this->assertTrue(
      collect($middleware)->contains(fn($m) => str_contains($m, 'throttle:login')),
      '2FA verify route should include throttle:login middleware'
    );
  }

  public function test_profile_two_factor_routes_require_auth(): void
  {
    $routes = [
      ['api/v1/profile/2fa/setup', 'POST'],
      ['api/v1/profile/2fa/confirm', 'POST'],
      ['api/v1/profile/2fa/recovery-codes/regenerate', 'POST'],
      ['api/v1/profile/2fa/disable', 'POST'],
    ];

    foreach ($routes as [$uri, $method]) {
      $route = $this->findRoute($uri, $method);
      $this->assertNotNull($route, "Route {$method} {$uri} is missing");

      $middleware = $route->gatherMiddleware();
      $this->assertTrue(
        collect($middleware)->contains(fn($m) => str_contains($m, 'auth:api') || $m === 'auth'),
        "Route {$method} {$uri} should include auth middleware"
      );
    }
  }

  public function test_profile_sensitive_two_factor_actions_are_throttled(): void
  {
    $routes = [
      ['api/v1/profile/2fa/confirm', 'POST'],
      ['api/v1/profile/2fa/recovery-codes/regenerate', 'POST'],
      ['api/v1/profile/2fa/disable', 'POST'],
    ];

    foreach ($routes as [$uri, $method]) {
      $route = $this->findRoute($uri, $method);
      $this->assertNotNull($route, "Route {$method} {$uri} is missing");

      $middleware = $route->gatherMiddleware();
      $this->assertTrue(
        collect($middleware)->contains(fn($m) => str_contains($m, 'throttle:login')),
        "Route {$method} {$uri} should include throttle:login middleware"
      );
    }
  }

  public function test_protected_routes_enforce_required_two_factor_setup(): void
  {
    $route = $this->findRoute('api/v1/courses', 'GET');

    $this->assertNotNull($route, 'Protected courses route is missing');

    $middleware = $route->gatherMiddleware();
    $this->assertTrue(
      collect($middleware)->contains(fn($m) => str_contains($m, '2fa.setup.required')),
      'Protected routes should block privileged sessions until required 2FA setup is confirmed'
    );
  }
}
