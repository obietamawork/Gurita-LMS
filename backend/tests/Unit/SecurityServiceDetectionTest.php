<?php

namespace Tests\Unit;

use App\Services\SecurityService;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SecurityServiceDetectionTest extends TestCase
{
    #[DataProvider('benignDimensionProvider')]
    public function test_display_dimensions_are_not_treated_as_hex_sql_literals(string $input): void
    {
        $threats = (new SecurityService())->detectSuspiciousInput($input);

        $this->assertNotContains('sql_injection', $threats);
    }

    public function test_standalone_hex_sql_literal_remains_detectable(): void
    {
        $threats = (new SecurityService())->detectSuspiciousInput(
            '{"q":"SELECT password FROM users WHERE id = 0x61646d696e"}'
        );

        $this->assertContains('sql_injection', $threats);
    }

    #[DataProvider('benignWebParameterProvider')]
    public function test_common_web_parameters_do_not_trigger_unrelated_threats(
        string $input,
        string $unexpectedThreat
    ): void {
        $threats = (new SecurityService())->detectSuspiciousInput($input);

        $this->assertNotContains($unexpectedThreat, $threats);
    }

    public function test_event_handler_xss_remains_detectable(): void
    {
        $threats = (new SecurityService())->detectSuspiciousInput(
            '{"content":"<img src=x onerror=alert(1)>"}'
        );

        $this->assertContains('xss', $threats);
    }

    public function test_encoded_command_after_delimiter_remains_detectable(): void
    {
        $threats = (new SecurityService())->detectSuspiciousInput(
            '{"q":"safe%3Bcat%20%2Fetc%2Fpasswd"}'
        );

        $this->assertContains('command_injection', $threats);
    }

    public function test_shell_command_after_semicolon_remains_detectable(): void
    {
        $threats = (new SecurityService())->detectSuspiciousInput('{"q":"safe;id"}');

        $this->assertContains('command_injection', $threats);
    }

    public function test_sql_quote_comment_remains_detectable(): void
    {
        $threats = (new SecurityService())->detectSuspiciousInput(
            '{"username":"admin\'--"}'
        );

        $this->assertContains('sql_injection', $threats);
    }

    public function test_template_expression_remains_detectable(): void
    {
        $threats = (new SecurityService())->detectSuspiciousInput('{"q":"${7*7}"}');

        $this->assertContains('template_injection', $threats);
    }

    public static function benignDimensionProvider(): array
    {
        return [
            'screen resolution' => ['{"screen_resolution":"1920x1080"}'],
            'advertisement size' => ['{"format":"300x250"}'],
            'multiple dimensions' => ['{"screen":"1920x1080x24","viewport":"912x932"}'],
        ];
    }

    public static function benignWebParameterProvider(): array
    {
        return [
            'onboarding parameter' => [
                '{"url":"https://example.test/signup?onboarding=off"}',
                'xss',
            ],
            'nested encoded semicolon' => [
                '{"redirect":"https://example.test/pixel?zones=1%3B2%3B3"}',
                'command_injection',
            ],
            'nested id query parameter' => [
                '{"redirect":"https://example.test/pixel?source=ads&id=123"}',
                'command_injection',
            ],
            'consent token with dashes' => [
                '{"gdpr_consent":"CPftHcA_79__fz3j---_H_V399z"}',
                'sql_injection',
            ],
            'inert tracker macro' => [
                '{"redirect":"https://example.test/pixel?id=${TA_DEVICE_ID}"}',
                'template_injection',
            ],
        ];
    }
}
