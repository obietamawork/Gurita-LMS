<?php

namespace Tests\Feature\Security;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class BannedUserSessionTest extends TestCase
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

  private function createActiveUser(): User
  {
    $user = User::create([
      'id' => Str::uuid(),
      'name' => 'Session Status Test User',
      'email' => 'session.status.' . uniqid() . '@example.com',
      'password' => Hash::make('password'),
      'status' => 'active',
      'email_verified_at' => now(),
    ]);
    $user->assignRole('student');

    return $user;
  }

  public function test_existing_token_still_works_while_the_account_is_active(): void
  {
    $user = $this->createActiveUser();
    $token = JWTAuth::fromUser($user);

    // getJson() only sends cookies when withCredentials() is enabled first -
    // otherwise prepareCookiesForJsonRequest() silently returns [].
    $response = $this->withCredentials()->withUnencryptedCookie('access_token', $token)->getJson('/api/v1/auth/me');

    $response->assertStatus(200);
    $response->assertJsonPath('data.user.email', $user->email);
  }

  public function test_existing_token_is_rejected_once_the_account_is_deactivated(): void
  {
    $user = $this->createActiveUser();
    $token = JWTAuth::fromUser($user);
    $this->withCredentials()->withUnencryptedCookie('access_token', $token);

    // Sanity check: the token is valid before the status change.
    $this->getJson('/api/v1/auth/me')->assertStatus(200);

    // Simulate an admin deactivating the account mid-session (ASVS V7.4.2).
    $user->update(['status' => 'inactive']);

    // The JWT guard memoizes its resolved user for the lifetime of the guard
    // instance (JWTGuard::user(), tymon/jwt-auth). Laravel's test kernel
    // reuses the same application/guard instance across calls within one
    // test method, so without this the second call would see the first
    // call's cached (still-active) user even though the DB row changed. In
    // real usage every HTTP request is a fresh PHP-FPM process with a fresh
    // guard, so this reset only compensates for a testing-only artifact.
    Auth::forgetGuards();

    $response = $this->getJson('/api/v1/auth/me');

    $response->assertStatus(401);
  }

  public function test_existing_token_is_rejected_once_the_account_is_banned(): void
  {
    $user = $this->createActiveUser();
    $token = JWTAuth::fromUser($user);
    $this->withCredentials()->withUnencryptedCookie('access_token', $token);

    $this->getJson('/api/v1/auth/me')->assertStatus(200);

    $user->update(['status' => 'banned']);
    Auth::forgetGuards();

    $response = $this->getJson('/api/v1/auth/me');

    $response->assertStatus(401);
  }
}
