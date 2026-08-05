<?php

require __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

use Illuminate\Support\Facades\Http;

$aiServiceUrl = config('services.ai.url', env('AI_SERVICE_URL', 'http://ai-service:8001'));

echo "Testing AI Service at: {$aiServiceUrl}\n";

try {
  $response = Http::timeout(60)
    ->post("{$aiServiceUrl}/api/v1/ai/study-help", [
      'question' => 'apa itu OOP?',
    ]);

  echo "Status: " . $response->status() . "\n";
  echo "Successful: " . ($response->successful() ? 'yes' : 'no') . "\n";

  if ($response->successful()) {
    $data = $response->json();
    echo "Response: " . substr($data['response'] ?? 'NO RESPONSE', 0, 300) . "\n";
  } else {
    echo "Error: " . $response->body() . "\n";
  }
} catch (\Exception $e) {
  echo "Exception: " . $e->getMessage() . "\n";
}
