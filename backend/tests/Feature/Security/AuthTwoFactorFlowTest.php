<?php

namespace Tests\Feature\Security;

use App\Http\Controllers\Api\Auth\AuthController;
use App\Models\User;
use App\Support\AuthCookie;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Spatie\Permission\Models\Role;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class AuthTwoFactorFlowTest extends TestCase
{
  use DatabaseTransactions;

  private const TEST_PASSWORD_HASH = '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi';
  private const TEST_2FA_SECRET = 'JBSWY3DPEHPK3PXP';
  private const TEST_RECOVERY_CODE = 'ABCD-1234';
  private const TEST_RECOVERY_CODE_HASH = '$2y$10$5x5zpTYdVIhySJ9b1IPOJO9jzvItftbRMtTleNfuM0knSTY9GqIUK';
  private static int $uuidCounter = 1;

  private function deterministicUuid(): string
  {
    $timePart = preg_replace('/[^0-9]/', '', (string) microtime(true));
    $counterPart = str_pad((string) self::$uuidCounter++, 3, '0', STR_PAD_LEFT);
    $suffix = substr(str_pad($timePart . $counterPart, 12, '0', STR_PAD_LEFT), -12);
    return '00000000-0000-4000-8000-' . $suffix;
  }

  protected function setUp(): void
  {
    parent::setUp();

    // Isolate auth business flow from middleware stack in this test class.
    $this->withoutMiddleware();

    // Prevent activitylog side effects from slowing or blocking model creation in tests.
    User::$logDisabled = true;
  }

  protected function tearDown(): void
  {
    User::$logDisabled = false;
    parent::tearDown();
  }

  private function createTwoFactorUser(string $password = 'password'): array
  {
    $secret = self::TEST_2FA_SECRET;
    $userId = $this->deterministicUuid();

    DB::table('users')->insert([
      'id' => $userId,
      'name' => 'Security Test User',
      'email' => 'security.test.' . uniqid() . '@example.com',
      'password' => self::TEST_PASSWORD_HASH,
      'status' => 'active',
      'two_factor_secret' => $secret,
      'two_factor_confirmed_at' => now(),
      'password_changed_at' => now(),
      'created_at' => now(),
      'updated_at' => now(),
    ]);

    $user = User::query()->findOrFail($userId);

    return [$user, $secret, $password];
  }

  private function seedChallengeForUser(User $user): string
  {
    $challengeId = $this->deterministicUuid();
    Cache::put('auth:2fa:challenge:' . $challengeId, [
      'user_id' => $user->id,
      'email' => $user->email,
      'ip' => '127.0.0.1',
      'attempts' => 0,
      'created_at' => now()->toIso8601String(),
    ], now()->addMinutes(5));

    return $challengeId;
  }

  private function callVerify(array $payload)
  {
    return $this->callVerifyFromIp($payload, '127.0.0.1');
  }

  private function callVerifyFromIp(array $payload, string $ip)
  {
    /** @var AuthController $controller */
    $controller = app(AuthController::class);

    $request = Request::create('/api/v1/auth/2fa/verify', 'POST', $payload);
    $request->server->set('REMOTE_ADDR', $ip);

    return $controller->verifyTwoFactor($request);
  }

  public function test_verify_two_factor_rejects_invalid_challenge_id(): void
  {
    $response = $this->callVerify([
      'challenge_id' => 'invalid-challenge',
      'otp' => '123456',
    ]);

    $this->assertSame(401, $response->getStatusCode());
    $json = $response->getData(true);
    $this->assertFalse($json['success']);
    $this->assertSame('2FA challenge expired or invalid', $json['message']);
  }

  public function test_verify_two_factor_with_valid_otp_sets_auth_cookie(): void
  {
    JWTAuth::shouldReceive('fromUser')->once()->andReturn('test-jwt-token');

    app()->instance('pragmarx.google2fa', new class {
      public function verifyKey(string $secret, string $otp): bool
      {
        return $secret !== '' && $otp === '123456';
      }
    });

    [$user] = $this->createTwoFactorUser();
    $challengeId = $this->seedChallengeForUser($user);

    $verify = $this->callVerify([
      'challenge_id' => $challengeId,
      'otp' => '123456',
    ]);

    $this->assertSame(200, $verify->getStatusCode());
    $json = $verify->getData(true);
    $this->assertTrue($json['success']);
    $this->assertFalse($json['data']['requires_2fa']);
    $this->assertArrayNotHasKey('token', $json['data']);
    $this->assertArrayHasKey('user', $json['data']);

    $cookie = $verify->headers->getCookies()[0] ?? null;
    $this->assertNotNull($cookie);
    $this->assertSame(AuthCookie::NAME, $cookie->getName());
    $this->assertSame('test-jwt-token', $cookie->getValue());
    $this->assertTrue($cookie->isHttpOnly());
  }

  public function test_verify_two_factor_with_recovery_code_sets_auth_cookie_and_consumes_code(): void
  {
    JWTAuth::shouldReceive('fromUser')->once()->andReturn('test-jwt-token');

    [$user] = $this->createTwoFactorUser();
    $user->two_factor_recovery_codes = [self::TEST_RECOVERY_CODE_HASH];
    $user->save();

    $challengeId = $this->seedChallengeForUser($user);

    $verify = $this->callVerify([
      'challenge_id' => $challengeId,
      'recovery_code' => self::TEST_RECOVERY_CODE,
    ]);

    $this->assertSame(200, $verify->getStatusCode());
    $json = $verify->getData(true);
    $this->assertTrue($json['success']);
    $this->assertFalse($json['data']['requires_2fa']);
    $this->assertSame(0, $json['data']['recovery_codes_remaining']);
    $this->assertArrayNotHasKey('token', $json['data']);

    $cookie = $verify->headers->getCookies()[0] ?? null;
    $this->assertNotNull($cookie);
    $this->assertSame(AuthCookie::NAME, $cookie->getName());

    $user->refresh();
    $this->assertSame(0, $user->recoveryCodesCount());
  }

  public function test_verify_two_factor_replay_after_success_is_rejected(): void
  {
    JWTAuth::shouldReceive('fromUser')->once()->andReturn('test-jwt-token');

    app()->instance('pragmarx.google2fa', new class {
      public function verifyKey(string $secret, string $otp): bool
      {
        return $secret !== '' && $otp === '123456';
      }
    });

    [$user] = $this->createTwoFactorUser();
    $challengeId = $this->seedChallengeForUser($user);

    $first = $this->callVerify([
      'challenge_id' => $challengeId,
      'otp' => '123456',
    ]);

    $this->assertSame(200, $first->getStatusCode());

    $replay = $this->callVerify([
      'challenge_id' => $challengeId,
      'otp' => '123456',
    ]);

    $this->assertSame(401, $replay->getStatusCode());
    $replayJson = $replay->getData(true);
    $this->assertSame('2FA challenge expired or invalid', $replayJson['message']);
  }

  public function test_verify_two_factor_rejects_origin_ip_mismatch(): void
  {
    [$user] = $this->createTwoFactorUser();
    $challengeId = $this->seedChallengeForUser($user);

    $response = $this->callVerifyFromIp([
      'challenge_id' => $challengeId,
      'otp' => '123456',
    ], '203.0.113.12');

    $this->assertSame(401, $response->getStatusCode());
    $json = $response->getData(true);
    $this->assertSame('2FA challenge origin mismatch', $json['message']);

    $cacheKey = 'auth:2fa:challenge:' . $challengeId;
    $this->assertNotNull(Cache::get($cacheKey));
  }

  public function test_verify_two_factor_with_invalid_recovery_code_returns_unauthorized(): void
  {
    [$user] = $this->createTwoFactorUser();
    $user->two_factor_recovery_codes = [self::TEST_RECOVERY_CODE_HASH];
    $user->save();

    $challengeId = $this->seedChallengeForUser($user);

    $response = $this->callVerify([
      'challenge_id' => $challengeId,
      'recovery_code' => 'WXYZ-9999',
    ]);

    $this->assertSame(401, $response->getStatusCode());
    $json = $response->getData(true);
    $this->assertSame('Invalid OTP', $json['message']);

    $user->refresh();
    $this->assertSame(1, $user->recoveryCodesCount());
  }

  public function test_verify_two_factor_locks_challenge_after_five_failed_attempts(): void
  {
    app()->instance('pragmarx.google2fa', new class {
      public function verifyKey(string $secret, string $otp): bool
      {
        return false;
      }
    });

    [$user] = $this->createTwoFactorUser();
    $challengeId = $this->seedChallengeForUser($user);

    for ($i = 1; $i <= 4; $i++) {
      $response = $this->callVerify([
        'challenge_id' => $challengeId,
        'otp' => '000000',
      ]);

      $this->assertSame(401, $response->getStatusCode());
      $json = $response->getData(true);
      $this->assertSame('Invalid OTP', $json['message']);
    }

    $finalResponse = $this->callVerify([
      'challenge_id' => $challengeId,
      'otp' => '000000',
    ]);

    $this->assertSame(401, $finalResponse->getStatusCode());
    $finalJson = $finalResponse->getData(true);
    $this->assertSame('Invalid OTP. Challenge locked. Please login again', $finalJson['message']);

    $cacheKey = 'auth:2fa:challenge:' . $challengeId;
    $this->assertNull(Cache::get($cacheKey));
  }

  public function test_login_privileged_user_without_two_factor_setup_sets_auth_cookie_with_setup_flag(): void
  {
    $email = 'security.admin.' . uniqid() . '@example.com';

    DB::table('users')->insert([
      'id' => $this->deterministicUuid(),
      'name' => 'Security Admin',
      'email' => $email,
      'password' => self::TEST_PASSWORD_HASH,
      'status' => 'active',
      'two_factor_secret' => null,
      'two_factor_confirmed_at' => null,
      'password_changed_at' => now(),
      'created_at' => now(),
      'updated_at' => now(),
    ]);

    $user = User::query()->where('email', $email)->firstOrFail();
    Role::findOrCreate('admin', 'api');
    $user->assignRole('admin');

    $response = $this->postJson('/api/v1/auth/login', [
      'email' => $email,
      'password' => 'password',
    ]);

    $response->assertStatus(200);
    $response->assertJsonPath('success', true);
    $response->assertJsonPath('data.requires_2fa_setup', true);
    $response->assertJsonPath('data.user.requires_two_factor_setup', true);
    $response->assertJsonPath('data.requires_2fa', false);
    $response->assertJsonMissingPath('data.token');
    $response->assertJsonStructure([
      'data' => ['user', 'requires_2fa_setup', 'requires_2fa', 'requires_password_change'],
    ]);
    $response->assertCookie(AuthCookie::NAME);
  }

  public function test_login_teacher_without_two_factor_does_not_require_setup(): void
  {
    config()->set('security.two_factor.required_for_roles', ['admin', 'auditor']);
    $email = 'teacher.no.2fa.' . uniqid() . '@example.com';

    DB::table('users')->insert([
      'id' => $this->deterministicUuid(),
      'name' => 'Teacher Without 2FA',
      'email' => $email,
      'password' => self::TEST_PASSWORD_HASH,
      'status' => 'active',
      'two_factor_secret' => null,
      'two_factor_confirmed_at' => null,
      'password_changed_at' => now(),
      'created_at' => now(),
      'updated_at' => now(),
    ]);

    $user = User::query()->where('email', $email)->firstOrFail();
    Role::findOrCreate('teacher', 'api');
    $user->assignRole('teacher');

    $response = $this->postJson('/api/v1/auth/login', [
      'email' => $email,
      'password' => 'password',
    ]);

    $response->assertStatus(200);
    $response->assertJsonPath('data.requires_2fa_setup', false);
    $response->assertJsonPath('data.user.requires_two_factor_setup', false);
  }
}
