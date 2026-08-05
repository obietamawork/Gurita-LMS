<?php

namespace Tests\Feature\Security;

use App\Services\SecurityService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class IdsResearchAblationTest extends TestCase
{
    use DatabaseTransactions;

    private string $testIp;

    protected function setUp(): void
    {
        parent::setUp();

        $this->testIp = '192.0.2.' . random_int(1, 254);
        $request = Request::create('/api/v1/profile', 'PUT', server: [
            'REMOTE_ADDR' => $this->testIp,
            'HTTP_USER_AGENT' => 'Gurita-Ablation-Test',
        ]);
        $this->app->instance('request', $request);
        config()->set('security.ids.detection_enabled', true);
        config()->set('security.ids.deduplication_enabled', true);
        config()->set('security.ids.deduplication_window_seconds', 60);
    }

    public function test_detection_off_control_does_not_write_threat_events(): void
    {
        config()->set('security.ids.detection_enabled', false);

        (new SecurityService())->logSecurityEvent('sql_injection_attempt', [
            'input_hash' => hash('sha256', 'ablation-control'),
        ]);

        $this->assertSame(0, DB::table('security_events')->where('ip_address', $this->testIp)->count());
        $this->assertSame(0, DB::table('suspicious_activities')->where('ip_address', $this->testIp)->count());
    }

    public function test_deduplication_on_preserves_occurrences_in_one_alert_row(): void
    {
        $service = new SecurityService();
        $service->logSecurityEvent('sql_injection_attempt', ['case' => 1]);
        $service->logSecurityEvent('sql_injection_attempt', ['case' => 2]);

        $this->assertSame(2, DB::table('security_events')->where('ip_address', $this->testIp)->count());
        $this->assertSame(1, DB::table('suspicious_activities')->where('ip_address', $this->testIp)->count());

        $details = json_decode(
            (string) DB::table('suspicious_activities')->where('ip_address', $this->testIp)->value('details'),
            true
        );
        $this->assertSame(2, $details['occurrence_count']);
    }

    public function test_deduplication_off_stores_each_alert_occurrence(): void
    {
        config()->set('security.ids.deduplication_enabled', false);

        $service = new SecurityService();
        $service->logSecurityEvent('sql_injection_attempt', ['case' => 1]);
        $service->logSecurityEvent('sql_injection_attempt', ['case' => 2]);

        $this->assertSame(2, DB::table('security_events')->where('ip_address', $this->testIp)->count());
        $this->assertSame(2, DB::table('suspicious_activities')->where('ip_address', $this->testIp)->count());
    }
}
