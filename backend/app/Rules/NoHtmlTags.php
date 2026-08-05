<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

class NoHtmlTags implements ValidationRule
{
  protected array $allowedTags;

  public function __construct(array $allowedTags = [])
  {
    $this->allowedTags = $allowedTags;
  }

  /**
   * Run the validation rule.
   */
  public function validate(string $attribute, mixed $value, Closure $fail): void
  {
    if (!is_string($value)) {
      return;
    }

    // Remove allowed tags temporarily
    $temp = $value;
    foreach ($this->allowedTags as $tag) {
      $temp = preg_replace("/<\/?{$tag}[^>]*>/i", '', $temp);
    }

    // Check for remaining HTML tags
    if (preg_match('/<[^>]+>/', $temp)) {
      $fail('The :attribute must not contain HTML tags.');
      return;
    }

    // Check for JavaScript event handlers
    if (preg_match('/on\w+\s*=/i', $value)) {
      $fail('The :attribute contains potentially unsafe content.');
      return;
    }

    // Check for JavaScript protocol
    if (preg_match('/javascript:/i', $value)) {
      $fail('The :attribute contains potentially unsafe content.');
      return;
    }
  }
}
