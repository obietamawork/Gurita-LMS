<?php

namespace App\Rules;

use App\Services\SecurityService;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class StrongPassword implements ValidationRule
{
  protected SecurityService $security;

  public function __construct()
  {
    $this->security = app(SecurityService::class);
  }

  /**
   * Run the validation rule.
   */
  public function validate(string $attribute, mixed $value, Closure $fail): void
  {
    $result = $this->security->validatePasswordStrength($value);

    if (!$result['valid']) {
      foreach ($result['errors'] as $error) {
        $fail($error);
      }
    }
  }
}
