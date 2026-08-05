<?php
require_once __DIR__ . '/vendor/autoload.php';

$app = require_once __DIR__ . '/bootstrap/app.php';
$app->make(\Illuminate\Contracts\Console\Kernel::class)->bootstrap();

// Get users
$users = \App\Models\User::select('id', 'name', 'email')->limit(5)->get();
foreach ($users as $u) {
  echo $u->email . "\n";
}
