<?php

namespace Tests\Feature\Security;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class TerminateSessionTest extends TestCase
{
  use DatabaseTransactions;

  protected function setUp(): void
  {
    parent::setUp();
    User::$logDisabled = true;
  }

  protected function tearDown(): void
  {
    User::$logDisabled = false;
    parent::tearDown();
  }

  /**
   * Reset auth state between test-client calls made as different users.
   * Auth::forgetGuards() alone isn't enough here: the JWTGuard driver is
   * built from the 'tymon.jwt' container singleton (Tymon\JWTAuth\JWT),
   * which memoizes the parsed token (getToken() only re-parses when
   * $this->token is still null) - NOT the same singleton behind the
   * JWTAuth facade ('tymon.jwt.auth'), so unsetting via the facade is a
   * no-op for guard resolution. Without resetting the right instance, a
   * second call in the same test keeps resolving the first call's user
   * regardless of which token/cookie is actually sent. Real requests never
   * hit this because each one gets a fresh PHP-FPM process and container.
   */
  private function switchUser(): void
  {
    Auth::forgetGuards();
    app('tymon.jwt')->unsetToken();
  }

  private function createUser(string $role, bool $twoFactorConfirmed = false): User
  {
    $user = User::create([
      'id' => Str::uuid(),
      'name' => ucfirst($role) . ' Terminate Test User',
      'email' => $role . '.terminate.' . uniqid() . '@example.com',
      'password' => Hash::make('password'),
      'status' => 'active',
      'email_verified_at' => now(),
      'two_factor_confirmed_at' => $twoFactorConfirmed ? now() : null,
    ]);
    $user->assignRole($role);

    return $user;
  }

  private function recordLoginAttempt(User $user): string
  {
    $id = (string) Str::uuid();

    DB::table('audit.login_attempts')->insert([
      'id' => $id,
      'email' => $user->email,
      'ip_address' => '127.0.0.1',
      'user_agent' => 'PHPUnit',
      'successful' => true,
      'created_at' => now(),
      'updated_at' => now(),
    ]);

    return $id;
  }

  public function test_auditor_can_terminate_another_users_session_and_their_token_stops_working(): void
  {
    $target = $this->createUser('student');
    $targetToken = JWTAuth::fromUser($target);
    $sessionId = $this->recordLoginAttempt($target);

    // Sanity check: the target's token works before termination.
    $this->withCredentials()->withUnencryptedCookie('access_token', $targetToken);
    $this->getJson('/api/v1/auth/me')->assertStatus(200);

    $this->switchUser();
    $auditor = $this->createUser('auditor', twoFactorConfirmed: true);
    $auditorToken = JWTAuth::fromUser($auditor);

    $response = $this->withCredentials()
      ->withUnencryptedCookie('access_token', $auditorToken)
      ->postJson("/api/v1/auditor/sessions/{$sessionId}/terminate");

    $response->assertStatus(200);
    $response->assertJsonPath('data.terminated_user_id', $target->id);

    $target->refresh();
    $this->assertNotNull($target->tokens_invalidated_at);

    // The pre-termination token must now be rejected (Authenticate middleware,
    // ASVS V7.4.5), even though it has not naturally expired.
    $this->switchUser();
    $this->withCredentials()
      ->withUnencryptedCookie('access_token', $targetToken)
      ->getJson('/api/v1/auth/me')
      ->assertStatus(401);

    // A token issued after termination must still work. iat and
    // tokens_invalidated_at are both second-precision and the middleware
    // treats an equal-second token as invalidated (safe default), so this
    // needs to land in a clearly later second.
    sleep(1);
    $this->switchUser();
    $freshToken = JWTAuth::fromUser($target);
    $this->withCredentials()
      ->withUnencryptedCookie('access_token', $freshToken)
      ->getJson('/api/v1/auth/me')
      ->assertStatus(200);
  }

  public function test_auditor_cannot_terminate_their_own_session(): void
  {
    $auditor = $this->createUser('auditor', twoFactorConfirmed: true);
    $sessionId = $this->recordLoginAttempt($auditor);
    $auditorToken = JWTAuth::fromUser($auditor);

    $response = $this->withCredentials()
      ->withUnencryptedCookie('access_token', $auditorToken)
      ->postJson("/api/v1/auditor/sessions/{$sessionId}/terminate");

    $response->assertStatus(422);
  }

  public function test_terminating_an_unknown_session_id_returns_404(): void
  {
    $auditor = $this->createUser('auditor', twoFactorConfirmed: true);
    $auditorToken = JWTAuth::fromUser($auditor);

    $response = $this->withCredentials()
      ->withUnencryptedCookie('access_token', $auditorToken)
      ->postJson('/api/v1/auditor/sessions/' . Str::uuid() . '/terminate');

    $response->assertStatus(404);
  }
}
