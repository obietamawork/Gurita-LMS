<?php

namespace App\Http\Middleware;

use App\Services\SecurityService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SanitizeInput
{
  protected SecurityService $security;

  public function __construct(SecurityService $security)
  {
    $this->security = $security;
  }

  /**
   * Handle an incoming request.
   * Sanitizes all input to prevent XSS attacks.
   */
  public function handle(Request $request, Closure $next): Response
  {
    // Fields that should allow sanitized HTML content.
    $htmlAllowedFields = [
      'content',
      'description',
      'body',
      'html_content',
      'lesson_content',
      'question_text',
      'explanation',
    ];

    // Fields that should not be sanitized
    $skipFields = [
      'password',
      'password_confirmation',
      'current_password',
      'token',
      'file',
      'files',
    ];

    // Fields that should preserve plain text symbols (e.g. <href>)
    // and only remove null bytes / control chars.
    $plainTextFields = [
      'title',
      'name',
      'short_description',
      'instructions',
      'question',
      'question_text',
      'correct_answer',
      'selected',
      'rubric_criteria',
      'feedback',
      'teacher_feedback',
      'answers',
      'options',
      'quiz_questions',
    ];

    // Lesson content is Markdown. Preserve its source symbols so inline and
    // fenced HTML examples survive storage; LessonPage renders it with raw
    // HTML disabled. Keep generic `content` fields on the HTML sanitizer.
    if ($request->is('api/v1/modules/*/lessons', 'api/v1/modules/*/lessons/*')) {
      $plainTextFields[] = 'content';
    }

    $input = $request->all();
    $sanitized = $this->sanitizeArray($input, $htmlAllowedFields, $skipFields, $plainTextFields);
    $request->merge($sanitized);

    // Check for suspicious input
    $this->checkForThreats($request);

    return $next($request);
  }

  /**
   * Recursively sanitize array
   */
  private function sanitizeArray(array $data, array $htmlAllowed, array $skip, array $plainTextFields, ?string $parentKey = null): array
  {
    foreach ($data as $key => $value) {
      if (in_array($key, $skip)) {
        continue;
      }

      $isPlainTextField = in_array((string) $key, $plainTextFields, true)
        || in_array((string) $parentKey, ['options', 'quiz_questions', 'answers'], true);

      if (is_string($value)) {
        if ($isPlainTextField) {
          $data[$key] = $this->security->sanitizePlainText($value);
        } elseif (in_array($key, $htmlAllowed, true)) {
          $data[$key] = $this->security->sanitizeHtml($value);
        } else {
          $data[$key] = $this->security->sanitizeInput($value);
        }
      } elseif (is_array($value)) {
        $data[$key] = $this->sanitizeArray($value, $htmlAllowed, $skip, $plainTextFields, (string) $key);
      }
    }

    return $data;
  }

  /**
   * Check for security threats in input
   */
  private function checkForThreats(Request $request): void
  {
    if (!config('security.ids.detection_enabled', true)) {
      return;
    }

    $input = $request->except(['password', 'password_confirmation', 'token']);
    $inputString = json_encode($input);

    $threats = $this->security->detectSuspiciousInput($inputString);

    if (!empty($threats)) {
      foreach ($threats as $threat) {
        $eventName = str_ends_with($threat, '_attempt') ? $threat : $threat . '_attempt';
        $this->security->logSecurityEvent($eventName, [
          'threat' => $threat,
          'path' => $request->path(),
          'method' => $request->method(),
          'input_hash' => $this->security->hashForLog($inputString),
        ]);
      }
    }
  }
}
