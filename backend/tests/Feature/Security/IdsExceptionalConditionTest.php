<?php

namespace Tests\Feature\Security;

use App\Http\Controllers\Api\AuditorController;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Tests\TestCase;

class IdsExceptionalConditionTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();

        $user = User::create([
            'id' => (string) Str::uuid(),
            'name' => 'Exceptional Condition Auditor',
            'email' => 'a10-' . Str::uuid() . '@example.test',
            'password' => 'A10-Test-Password',
            'status' => 'active',
            'email_verified_at' => now(),
        ]);
        $this->actingAs($user, 'api');
        config()->set('services.ai.enabled', true);
        config()->set('services.ai.url', 'http://ai-service:8001');
        config()->set('security.ids.llm_triage_enabled', true);
    }

    public function test_ai_provider_http_failure_returns_deterministic_fallback(): void
    {
        Http::fake(['*' => Http::response(['error' => 'provider unavailable'], 503)]);

        $data = $this->invokeInsight();

        $this->assertSame('fallback', $data['mode']);
        $this->assertSame('deterministic-fallback', $data['model']);
    }

    public function test_ai_provider_timeout_returns_deterministic_fallback(): void
    {
        Http::fake(function () {
            throw new ConnectionException('simulated provider timeout');
        });

        $data = $this->invokeInsight();

        $this->assertSame('fallback', $data['mode']);
        $this->assertSame('deterministic-fallback', $data['model']);
    }

    public function test_malformed_ai_output_returns_deterministic_fallback(): void
    {
        Http::fake(['*' => Http::response([
            'response' => ['unexpected' => 'object'],
            'model' => 'malformed-test-model',
        ], 200)]);

        $data = $this->invokeInsight();

        $this->assertSame('fallback', $data['mode']);
        $this->assertSame('deterministic-fallback', $data['model']);
    }

    public function test_llm_triage_toggle_avoids_provider_and_returns_fallback(): void
    {
        config()->set('security.ids.llm_triage_enabled', false);
        Http::fake();

        $data = $this->invokeInsight();

        $this->assertSame('fallback', $data['mode']);
        Http::assertNothingSent();
    }

    public function test_database_failure_returns_generic_service_unavailable_response(): void
    {
        DB::shouldReceive('table')
            ->once()
            ->with('suspicious_activities')
            ->andThrow(new \RuntimeException('simulated IDS database outage'));
        Log::shouldReceive('critical')->once();

        $response = app(AuditorController::class)->idsAiInsights();
        $payload = $response->getData(true);

        $this->assertSame(503, $response->getStatusCode());
        $this->assertFalse($payload['success']);
        $this->assertSame('IDS insight is temporarily unavailable.', $payload['message']);
        $this->assertStringNotContainsString('database', strtolower(json_encode($payload)));
    }

    private function invokeInsight(): array
    {
        $response = app(AuditorController::class)->idsAiInsights();
        $payload = $response->getData(true);

        $this->assertSame(200, $response->getStatusCode());
        $this->assertTrue($payload['success']);

        return $payload['data'];
    }
}
