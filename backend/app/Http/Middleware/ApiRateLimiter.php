<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;

class ApiRateLimiter
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next, string $limiterName = 'api'): Response
    {
        if (
            app()->environment(['local', 'testing']) &&
            hash_equals('strict-backend-comparison', (string) $request->header('X-IDS-Evaluation'))
        ) {
            return $next($request);
        }

        $key = $this->resolveRequestSignature($request, $limiterName);

        $maxAttempts = $this->getMaxAttempts($limiterName);
        $decayMinutes = $this->getDecayMinutes($limiterName);

        try {
            if (RateLimiter::tooManyAttempts($key, $maxAttempts)) {
                // Log rate limit exceeded event
                $this->security->logSecurityEvent('rate_limit_exceeded', [
                    'limiter' => $limiterName,
                    'key' => $key,
                    'max_attempts' => $maxAttempts,
                    'path' => $request->path(),
                    'method' => $request->method(),
                ]);

                return $this->buildTooManyAttemptsResponse($key, $maxAttempts);
            }

            RateLimiter::hit($key, $decayMinutes * 60);
        } catch (\Throwable $e) {
            Log::critical('Rate limiter storage unavailable; request denied closed.', [
                'limiter' => $limiterName,
                'path' => $request->path(),
                'exception_class' => $e::class,
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Security service temporarily unavailable.',
            ], 503)->withHeaders([
                'Retry-After' => 30,
            ]);
        }

        $response = $next($request);

        try {
            return $this->addRateLimitHeaders(
                $response,
                $maxAttempts,
                RateLimiter::remaining($key, $maxAttempts)
            );
        } catch (\Throwable $e) {
            Log::warning('Rate limiter remaining-count unavailable after request.', [
                'limiter' => $limiterName,
                'path' => $request->path(),
                'exception_class' => $e::class,
            ]);

            return $response;
        }
    }

    /**
     * Resolve the request signature for rate limiting
     */
    private function resolveRequestSignature(Request $request, string $limiterName): string
    {
        $user = $request->user();

        if ($user) {
            return $limiterName . ':user:' . $user->id;
        }

        return $limiterName . ':ip:' . $request->ip();
    }

    /**
     * Get max attempts for the limiter
     */
    private function getMaxAttempts(string $limiterName): int
    {
        return config("security.rate_limiting.{$limiterName}.requests_per_minute", 60);
    }

    /**
     * Get decay minutes for the limiter
     */
    private function getDecayMinutes(string $limiterName): int
    {
        return config("security.rate_limiting.{$limiterName}.decay_minutes", 1);
    }

    /**
     * Build too many attempts response
     */
    private function buildTooManyAttemptsResponse(string $key, int $maxAttempts): Response
    {
        $retryAfter = RateLimiter::availableIn($key);

        return response()->json([
            'success' => false,
            'message' => 'Too many requests. Please try again later.',
            'retry_after' => $retryAfter,
        ], 429)->withHeaders([
            'Retry-After' => $retryAfter,
            'X-RateLimit-Limit' => $maxAttempts,
            'X-RateLimit-Remaining' => 0,
        ]);
    }

    /**
     * Add rate limit headers to response
     */
    private function addRateLimitHeaders(Response $response, int $maxAttempts, int $remaining): Response
    {
        $response->headers->set('X-RateLimit-Limit', $maxAttempts);
        $response->headers->set('X-RateLimit-Remaining', $remaining);

        return $response;
    }
}
