<?php

namespace App\Http\Middleware;

use App\Models\ActivityLog;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

class AuditLog
{
    /**
     * Handle an incoming request.
     */
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        // Only log non-GET requests or sensitive operations
        if ($this->shouldLog($request, $response)) {
            $this->logActivity($request, $response);
        }

        return $response;
    }

    /**
     * Determine if the request should be logged
     */
    private function shouldLog(Request $request, Response $response): bool
    {
        // Always log non-GET requests
        if (!$request->isMethod('GET')) {
            return true;
        }

        // Log sensitive GET requests (downloads, exports, etc.)
        $sensitiveRoutes = [
            'download',
            'export',
            'report',
            'certificate',
        ];

        foreach ($sensitiveRoutes as $route) {
            if (str_contains($request->path(), $route)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Log the activity
     */
    private function logActivity(Request $request, Response $response): void
    {
        try {
            $user = Auth::user();

            $action = $request->method() . ' ' . $request->path();

            $data = [
                'user_id' => $user?->id,
                'action' => mb_substr($action, 0, 100),
                'entity_type' => mb_substr($this->extractEntityType($request) ?? '', 0, 50),
                'entity_id' => $request->route('id') ?? $request->route('courseId') ?? $request->route('moduleId'),
                'old_values' => null,
                'new_values' => $this->sanitizeRequestData($request->all()),
                'ip_address' => $request->ip(),
                'user_agent' => mb_substr($request->userAgent() ?? '', 0, 255),
                // audit.activity_logs.created_at is `timestamp with time
                // zone`. Binding a bare Asia/Jakarta wall-clock string here
                // gets misread by Postgres as UTC (server session tz=UTC),
                // storing the row 7 hours in the future. Convert explicitly
                // to UTC so the stored instant is unambiguous.
                'created_at' => now()->utc(),
            ];

            // Insert into audit schema
            DB::table('audit.activity_logs')->insert($data);
        } catch (\Throwable $e) {
            // Never let audit logging break the actual request
            \Illuminate\Support\Facades\Log::warning('Audit log failed: ' . $e->getMessage());
        }
    }

    /**
     * Extract entity type from request path
     */
    private function extractEntityType(Request $request): ?string
    {
        $segments = explode('/', $request->path());

        // For paths like api/v1/courses, entity is segment index 2 (courses).
        if (($segments[0] ?? null) === 'api' && ($segments[1] ?? null) === 'v1') {
            return $segments[2] ?? null;
        }

        // Fallback for other path formats.
        return $segments[1] ?? $segments[0] ?? null;
    }

    /**
     * Sanitize request data (remove sensitive fields)
     */
    private function sanitizeRequestData(array $data): string
    {
        $sanitized = $this->recursiveRedact($data);
        return json_encode($sanitized);
    }

    /**
     * Recursively redact sensitive fields in request payload.
     */
    private function recursiveRedact(mixed $value): mixed
    {
        if (!is_array($value)) {
            return $value;
        }

        $sensitive = [
            'password',
            'password_confirmation',
            'token',
            'secret',
            'api_key',
            'authorization',
            'access_token',
            'refresh_token',
            'openrouter_api_key',
        ];

        $output = [];
        foreach ($value as $key => $item) {
            $normalizedKey = strtolower((string) $key);
            if (in_array($normalizedKey, $sensitive, true)) {
                $output[$key] = '[REDACTED]';
                continue;
            }

            $output[$key] = is_array($item) ? $this->recursiveRedact($item) : $item;
        }

        return $output;
    }
}
