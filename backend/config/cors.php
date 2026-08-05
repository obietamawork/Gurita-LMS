<?php

$allowedOrigins = array_values(array_filter(array_map(
  static fn(string $origin): string => trim($origin),
  explode(',', (string) env('CORS_ALLOWED_ORIGINS', 'http://localhost:5173,http://localhost:3000'))
), static fn(string $origin): bool => $origin !== ''));

$supportsCredentials = filter_var(
  env('CORS_SUPPORTS_CREDENTIALS', false),
  FILTER_VALIDATE_BOOLEAN,
  FILTER_NULL_ON_FAILURE
);

return [

  /*
    |--------------------------------------------------------------------------
    | Cross-Origin Resource Sharing (CORS) Configuration
    |--------------------------------------------------------------------------
    |
    | Here you may configure your settings for cross-origin resource sharing
    | or "CORS". This determines what cross-origin operations may execute
    | in web browsers. You are free to adjust these settings as needed.
    |
    | To learn more: https://developer.mozilla.org/en-US/docs/Web/HTTP/CORS
    |
    */

  'paths' => ['api/*', 'sanctum/csrf-cookie'],

  'allowed_methods' => ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],

  'allowed_origins' => $allowedOrigins,

  'allowed_origins_patterns' => [],

  'allowed_headers' => [
    'Content-Type',
    'Authorization',
    'X-Requested-With',
    'X-CSRF-TOKEN',
    'X-Request-ID',
  ],

  'exposed_headers' => [],

  'max_age' => 0,

  'supports_credentials' => $supportsCredentials ?? false,

];
