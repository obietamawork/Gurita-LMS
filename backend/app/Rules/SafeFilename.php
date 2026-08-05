<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class SafeFilename implements ValidationRule
{
  /**
   * Run the validation rule.
   */
  public function validate(string $attribute, mixed $value, Closure $fail): void
  {
    // Check for path traversal
    if (preg_match('/\.\.\/|\.\.\\\\/', $value)) {
      $fail('The :attribute contains invalid path characters.');
      return;
    }

    // Check for dangerous extensions
    $dangerousExtensions = [
      'php',
      'phtml',
      'php3',
      'php4',
      'php5',
      'phps',
      'phar',
      'exe',
      'sh',
      'bat',
      'cmd',
      'com',
      'vbs',
      'js',
      'jar',
      'asp',
      'aspx',
      'cgi',
      'pl',
      'py',
      'rb',
      'htaccess',
    ];

    $extension = strtolower(pathinfo($value, PATHINFO_EXTENSION));
    if (in_array($extension, $dangerousExtensions)) {
      $fail('The :attribute has an invalid file extension.');
      return;
    }

    // Check for null bytes
    if (strpos($value, "\0") !== false) {
      $fail('The :attribute contains invalid characters.');
      return;
    }

    // Check for control characters
    if (preg_match('/[\x00-\x1f\x7f]/', $value)) {
      $fail('The :attribute contains invalid characters.');
      return;
    }

    // Check for double extensions
    if (preg_match('/\.[^.]+\.[^.]+$/', $value)) {
      $secondToLast = pathinfo(pathinfo($value, PATHINFO_FILENAME), PATHINFO_EXTENSION);
      if (in_array(strtolower($secondToLast), $dangerousExtensions)) {
        $fail('The :attribute has a potentially dangerous double extension.');
      }
    }
  }
}
