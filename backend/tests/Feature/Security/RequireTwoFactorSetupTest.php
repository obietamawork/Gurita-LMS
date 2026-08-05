<?php

namespace Tests\Feature\Security;

use App\Http\Middleware\RequireTwoFactorSetup;
use Illuminate\Http\Request;
use Tests\TestCase;

class RequireTwoFactorSetupTest extends TestCase
{
    private function userWithoutTwoFactor(string $role = 'admin'): object
    {
        return new class($role)
        {
            public function __construct(private readonly string $role) {}

            public function hasAnyRole(array $roles): bool
            {
                return in_array($this->role, $roles, true);
            }

            public function hasTwoFactorEnabled(): bool
            {
                return false;
            }
        };
    }

    public function test_privileged_session_can_read_dashboard_before_required_setup(): void
    {
        $request = Request::create('/api/v1/teacher/courses', 'GET');
        $request->setUserResolver(fn () => $this->userWithoutTwoFactor());

        $response = (new RequireTwoFactorSetup)->handle(
            $request,
            fn () => response()->json(['success' => true])
        );

        $this->assertSame(200, $response->getStatusCode());
    }

    public function test_privileged_session_requires_step_up_for_state_change(): void
    {
        $request = Request::create('/api/v1/courses', 'POST');
        $request->setUserResolver(fn () => $this->userWithoutTwoFactor());

        $response = (new RequireTwoFactorSetup)->handle(
            $request,
            fn () => response()->json(['success' => true])
        );

        $this->assertSame(403, $response->getStatusCode());
        $this->assertSame(
            'TWO_FACTOR_SETUP_REQUIRED',
            $response->getData(true)['code']
        );
        $this->assertSame(
            'TWO_FACTOR_SETUP_REQUIRED',
            $response->getData(true)['error_code']
        );
    }

    public function test_teacher_without_two_factor_can_manage_learning_content(): void
    {
        config()->set('security.two_factor.required_for_roles', ['admin', 'auditor']);
        $request = Request::create('/api/v1/courses/course-id', 'PUT');
        $request->setUserResolver(fn () => $this->userWithoutTwoFactor('teacher'));

        $response = (new RequireTwoFactorSetup)->handle(
            $request,
            fn () => response()->json(['success' => true])
        );

        $this->assertSame(200, $response->getStatusCode());
    }

    public function test_required_setup_endpoints_remain_accessible(): void
    {
        foreach ([
            '/api/v1/profile/2fa/setup',
            '/api/v1/profile/2fa/confirm',
        ] as $path) {
            $request = Request::create($path, 'POST');
            $request->setUserResolver(fn () => $this->userWithoutTwoFactor());

            $response = (new RequireTwoFactorSetup)->handle(
                $request,
                fn () => response()->json(['success' => true])
            );

            $this->assertSame(200, $response->getStatusCode(), $path);
        }
    }
}
