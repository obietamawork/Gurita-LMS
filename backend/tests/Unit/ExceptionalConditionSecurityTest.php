<?php

namespace Tests\Unit;

use App\Http\Middleware\ApiRateLimiter;
use App\Services\SecurityService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Mockery;
use RuntimeException;
use Tests\TestCase;

class ExceptionalConditionSecurityTest extends TestCase
{
    public function test_rate_limiter_storage_failure_denies_request_closed(): void
    {
        $security = Mockery::mock(SecurityService::class);
        $middleware = new ApiRateLimiter($security);
        $request = Request::create('/api/v1/courses', 'GET', server: [
            'REMOTE_ADDR' => '192.0.2.20',
        ]);
        $nextCalled = false;

        RateLimiter::shouldReceive('tooManyAttempts')
            ->once()
            ->andThrow(new RuntimeException('simulated redis outage'));
        Log::shouldReceive('critical')->once();

        $response = $middleware->handle(
            $request,
            function () use (&$nextCalled) {
                $nextCalled = true;
                return response()->json(['success' => true]);
            },
            'api'
        );

        $this->assertFalse($nextCalled);
        $this->assertSame(503, $response->getStatusCode());
        $this->assertSame(
            'Security service temporarily unavailable.',
            $response->getData(true)['message']
        );
    }

    public function test_security_event_database_failure_uses_hashed_emergency_record(): void
    {
        $request = Request::create('/api/v1/profile', 'PUT', server: [
            'REMOTE_ADDR' => '192.0.2.21',
        ]);
        $this->app->instance('request', $request);
        config()->set('security.ids.detection_enabled', true);

        DB::shouldReceive('table')
            ->once()
            ->with('security_events')
            ->andThrow(new RuntimeException('simulated database outage'));
        Log::shouldReceive('critical')->once();
        Cache::setDefaultDriver('array');
        Cache::clear();

        (new SecurityService())->logSecurityEvent('sql_injection_attempt', [
            'raw_payload' => "admin' OR 1=1 --",
        ]);

        $records = Cache::store()->getStore()->all(false);
        $emergencyRecords = array_filter(
            $records,
            fn ($value, $key): bool => str_starts_with($key, 'ids:emergency:'),
            ARRAY_FILTER_USE_BOTH
        );

        $this->assertCount(1, $emergencyRecords);
        $record = array_values($emergencyRecords)[0]['value'];
        $this->assertSame('sql_injection_attempt', $record['event']);
        $this->assertMatchesRegularExpression('/^[a-f0-9]{64}$/', $record['data_hash']);
        $this->assertArrayNotHasKey('raw_payload', $record);
    }
}
