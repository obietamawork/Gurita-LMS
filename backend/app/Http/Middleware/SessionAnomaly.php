<?php

namespace App\Http\Middleware;

use App\Services\SecurityService;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

class SessionAnomaly
{
  protected SecurityService $securityService;

  public function __construct(SecurityService $securityService)
  {
    $this->securityService = $securityService;
  }

  /**
   * Detect session anomalies for authenticated users.
   * Runs at most once per minute per user to avoid DB overhead.
   */
  public function handle(Request $request, Closure $next): Response
  {
    $userId = auth()->id();

    if ($userId) {
      $cacheKey = "session_anomaly_checked_{$userId}";

      if (!Cache::has($cacheKey)) {
        $this->securityService->detectSessionAnomaly($userId);
        Cache::put($cacheKey, true, now()->addMinute());
      }
    }

    return $next($request);
  }
}
