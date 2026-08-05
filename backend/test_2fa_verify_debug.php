<?php
require_once __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use App\Http\Controllers\Api\Auth\AuthController;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

User::$logDisabled = true;

echo "start\n";
$google2fa = app('pragmarx.google2fa');
$secret = $google2fa->generateSecretKey();
echo "secret generated\n";

$user = User::create([
  'name' => 'Debug Security User',
  'email' => 'debug.security.' . uniqid() . '@example.com',
  'password' => '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi',
  'status' => 'active',
  'two_factor_secret' => encrypt($secret),
  'two_factor_confirmed_at' => now(),
  'password_changed_at' => now(),
]);

echo "user created: {$user->id}\n";

$challengeId = (string) \Illuminate\Support\Str::uuid();
Cache::put('auth:2fa:challenge:' . $challengeId, [
  'user_id' => $user->id,
  'email' => $user->email,
  'ip' => '127.0.0.1',
  'attempts' => 0,
  'created_at' => now()->toIso8601String(),
], now()->addMinutes(5));

echo "challenge seeded: {$challengeId}\n";

$otp = (string) $google2fa->getCurrentOtp($secret);
echo "otp generated\n";

$request = Request::create('/api/v1/auth/2fa/verify', 'POST', [
  'challenge_id' => $challengeId,
  'otp' => $otp,
]);
$request->server->set('REMOTE_ADDR', '127.0.0.1');

$controller = app(AuthController::class);
echo "controller resolved\n";

$response = $controller->verifyTwoFactor($request);
echo "response status: " . $response->getStatusCode() . "\n";
echo $response->getContent() . "\n";
