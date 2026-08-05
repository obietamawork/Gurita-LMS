<?php
require_once __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

// Get first user 
$user = \App\Models\User::first();
if (!$user) {
  die("No user found\n");
}

echo "User: {$user->name} (ID: {$user->id})\n";

// Now test the AI endpoint directly
echo "\n--- Testing AI endpoint with internal request ---\n";

// Simulate the request
$request = new \Illuminate\Http\Request();
$request->merge([
  'message' => 'apa itu OOP?',
]);
$request->setUserResolver(function () use ($user) {
  return $user;
});

// Authenticate the user
\Illuminate\Support\Facades\Auth::login($user);

// Call the controller
$controller = new \App\Http\Controllers\Api\AIAssistantController();
$response = $controller->chat($request);

echo "Response: " . $response->getContent() . "\n";
