<?php
require_once __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use Illuminate\Support\Facades\Route;

$routes = collect(Route::getRoutes())->map(function ($route) {
  $uri = trim($route->uri(), '/');
  $middleware = $route->gatherMiddleware();

  return [
    'uri' => $uri,
    'methods' => $route->methods(),
    'middleware' => $middleware,
  ];
});

$mustBeProtectedPrefixes = [
  'api/v1/admin',
  'api/v1/auditor',
  'api/v1/audit',
  'api/v1/teacher',
  'api/v1/profile',
  'api/v1/ai/requests',
  'api/v1/ai/chat/history',
];

$mustHaveRoleByPrefix = [
  'api/v1/admin' => ['role:admin'],
  'api/v1/auditor' => ['role:auditor,admin'],
  'api/v1/audit' => ['role:auditor,admin'],
  'api/v1/teacher' => ['role:teacher,admin'],
];

$explicitPublicRoutes = [
  'api/health',
  'api/v1/auth/login',
  'api/v1/auth/2fa/verify',
  'api/v1/courses',
];

$findings = [];

foreach ($routes as $route) {
  $uri = $route['uri'];

  if (in_array($uri, $explicitPublicRoutes, true) || str_starts_with($uri, 'api/v1/courses/')) {
    continue;
  }

  $isSensitive = false;
  foreach ($mustBeProtectedPrefixes as $prefix) {
    if (str_starts_with($uri, $prefix)) {
      $isSensitive = true;
      break;
    }
  }

  if (!$isSensitive) {
    continue;
  }

  $mw = $route['middleware'];
  $hasAuth = collect($mw)->contains(fn($m) => str_contains($m, 'auth:api') || $m === 'auth');

  if (!$hasAuth) {
    $findings[] = [
      'uri' => $uri,
      'methods' => implode(',', $route['methods']),
      'issue' => 'Missing auth middleware',
      'middleware' => implode(', ', $mw),
    ];
    continue;
  }

  foreach ($mustHaveRoleByPrefix as $prefix => $requiredRoleMiddlewares) {
    if (!str_starts_with($uri, $prefix)) {
      continue;
    }

    $hasAnyRequiredRole = collect($mw)->contains(function ($m) use ($requiredRoleMiddlewares) {
      foreach ($requiredRoleMiddlewares as $required) {
        if (str_contains($m, $required)) {
          return true;
        }
      }
      return false;
    });

    if (!$hasAnyRequiredRole) {
      $findings[] = [
        'uri' => $uri,
        'methods' => implode(',', $route['methods']),
        'issue' => 'Missing expected role middleware',
        'middleware' => implode(', ', $mw),
      ];
    }
  }
}

echo "Security Route AuthZ Smoke Test\n";
echo "================================\n";

if (empty($findings)) {
  echo "PASS: No missing auth middleware found on sensitive route prefixes.\n";
  exit(0);
}

echo "FAIL: Found potential unauthorized endpoint exposures:\n\n";
foreach ($findings as $finding) {
  echo "- [{$finding['methods']}] {$finding['uri']}\n";
  echo "  Issue: {$finding['issue']}\n";
  echo "  Middleware: {$finding['middleware']}\n\n";
}

exit(1);
