<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Tests\TestCase;
use Tymon\JWTAuth\Facades\JWTAuth;

class ProfilePhoneTest extends TestCase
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

  public function test_updated_phone_number_is_returned_by_profile_update_and_auth_me(): void
  {
    $user = User::create([
      'id' => Str::uuid(),
      'name' => 'Phone Test User',
      'email' => 'phone.test.' . uniqid() . '@example.com',
      'password' => Hash::make('password'),
      'status' => 'active',
      'email_verified_at' => now(),
    ]);
    $user->assignRole('teacher');
    $token = JWTAuth::fromUser($user);

    $this->withCredentials()->withUnencryptedCookie('access_token', $token);

    $updateResponse = $this->putJson('/api/v1/profile', [
      'name' => $user->name,
      'phone' => '081234567890',
    ]);
    $updateResponse->assertStatus(200);
    $updateResponse->assertJsonPath('data.phone', '081234567890');

    // formatUserData() (used by /auth/me, login, and 2FA-verify) must also
    // return the saved phone number - it previously omitted the field
    // entirely, so a client re-fetching the profile right after saving saw
    // it revert to blank even though it was persisted correctly.
    $meResponse = $this->getJson('/api/v1/auth/me');
    $meResponse->assertStatus(200);
    $meResponse->assertJsonPath('data.user.phone', '081234567890');
  }
}
