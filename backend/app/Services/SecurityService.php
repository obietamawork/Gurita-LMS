<?php

namespace App\Services;

use App\Models\User;
use App\Notifications\SuspiciousActivityDetected;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Illuminate\Http\Request;

class SecurityService
{
  /**
   * Password strength levels
   */
  const PASSWORD_WEAK = 1;
  const PASSWORD_FAIR = 2;
  const PASSWORD_GOOD = 3;
  const PASSWORD_STRONG = 4;
  const PASSWORD_VERY_STRONG = 5;

  /**
   * Validate password strength according to security policy
   */
  public function validatePasswordStrength(string $password): array
  {
    $config = config('security.password');
    $errors = [];
    $score = 0;

    // Minimum length check
    if (strlen($password) < $config['min_length']) {
      $errors[] = "Password must be at least {$config['min_length']} characters long";
    } else {
      $score++;
    }

    // Uppercase check
    if ($config['require_uppercase'] && !preg_match('/[A-Z]/', $password)) {
      $errors[] = 'Password must contain at least one uppercase letter';
    } else {
      $score++;
    }

    // Lowercase check
    if ($config['require_lowercase'] && !preg_match('/[a-z]/', $password)) {
      $errors[] = 'Password must contain at least one lowercase letter';
    } else {
      $score++;
    }

    // Number check
    if ($config['require_numbers'] && !preg_match('/[0-9]/', $password)) {
      $errors[] = 'Password must contain at least one number';
    } else {
      $score++;
    }

    // Special character check
    if ($config['require_special'] && !preg_match('/[!@#$%^&*(),.?":{}|<>_\-+=\[\]\\\\\/`~]/', $password)) {
      $errors[] = 'Password must contain at least one special character';
    } else {
      $score++;
    }

    // Check for common passwords
    if ($this->isCommonPassword($password)) {
      $errors[] = 'Password is too common. Please choose a stronger password';
      $score = max(0, $score - 2);
    }

    // Check for sequential characters
    if ($this->hasSequentialChars($password)) {
      $errors[] = 'Password contains sequential characters (e.g., 123, abc)';
      $score = max(0, $score - 1);
    }

    // Check for repeated characters
    if ($this->hasRepeatedChars($password)) {
      $errors[] = 'Password contains too many repeated characters';
      $score = max(0, $score - 1);
    }

    // Additional strength bonus for length
    if (strlen($password) >= 12) $score++;
    if (strlen($password) >= 16) $score++;

    return [
      'valid' => empty($errors),
      'errors' => $errors,
      'score' => min($score, 5),
      'strength' => $this->getStrengthLabel($score),
    ];
  }

  /**
   * Check if password is in common passwords list
   */
  private function isCommonPassword(string $password): bool
  {
    $commonPasswords = [
      'password',
      'password123',
      '123456',
      '12345678',
      'qwerty',
      'abc123',
      'monkey',
      '1234567',
      'letmein',
      'trustno1',
      'dragon',
      'baseball',
      'iloveyou',
      'master',
      'sunshine',
      'ashley',
      'bailey',
      'passw0rd',
      'shadow',
      '123123',
      '654321',
      'superman',
      'qazwsx',
      'michael',
      'football',
      'password1',
      'password12',
      'princess',
      'azerty',
      'solo',
      'admin',
      'administrator',
      'root',
      'user',
      'test',
      'guest',
    ];

    return in_array(strtolower($password), $commonPasswords);
  }

  /**
   * Check for sequential characters
   */
  private function hasSequentialChars(string $password): bool
  {
    $sequences = [
      '012',
      '123',
      '234',
      '345',
      '456',
      '567',
      '678',
      '789',
      '890',
      'abc',
      'bcd',
      'cde',
      'def',
      'efg',
      'fgh',
      'ghi',
      'hij',
      'ijk',
      'jkl',
      'klm',
      'lmn',
      'mno',
      'nop',
      'opq',
      'pqr',
      'qrs',
      'rst',
      'stu',
      'tuv',
      'uvw',
      'vwx',
      'wxy',
      'xyz',
      'qwe',
      'wer',
      'ert',
      'rty',
      'tyu',
      'yui',
      'uio',
      'iop',
      'asd',
      'sdf',
      'dfg',
      'fgh',
      'ghj',
      'hjk',
      'jkl',
      'zxc',
      'xcv',
      'cvb',
      'vbn',
      'bnm',
    ];

    $lowerPassword = strtolower($password);
    foreach ($sequences as $seq) {
      if (strpos($lowerPassword, $seq) !== false) {
        return true;
      }
    }

    return false;
  }

  /**
   * Check for repeated characters
   */
  private function hasRepeatedChars(string $password): bool
  {
    return preg_match('/(.)\1{2,}/', $password) === 1;
  }

  /**
   * Get strength label from score
   */
  private function getStrengthLabel(int $score): string
  {
    return match (true) {
      $score >= 5 => 'very_strong',
      $score >= 4 => 'strong',
      $score >= 3 => 'good',
      $score >= 2 => 'fair',
      default => 'weak',
    };
  }

  /**
   * Check if account is locked due to failed attempts
   */
  public function isAccountLocked(string $identifier): bool
  {
    $config = config('security.lockout');
    $key = 'login_lockout:' . $identifier;

    return Cache::has($key);
  }

  /**
   * Increment failed login attempts
   */
  public function incrementFailedAttempts(string $identifier): int
  {
    $config = config('security.lockout');
    $key = 'login_attempts:' . $identifier;
    $lockoutKey = 'login_lockout:' . $identifier;

    $attempts = Cache::increment($key);

    if ($attempts === 1) {
      Cache::put($key, 1, now()->addMinutes($config['reset_after']));
    }

    // Lock account if max attempts reached
    if ($attempts >= $config['max_attempts']) {
      Cache::put($lockoutKey, true, now()->addMinutes($config['lockout_duration']));

      // Log security event
      $this->logSecurityEvent('account_locked', [
        'identifier' => $identifier,
        'attempts' => $attempts,
        'lockout_duration' => $config['lockout_duration'],
      ]);
    }

    return $attempts;
  }

  /**
   * Reset failed login attempts
   */
  public function resetFailedAttempts(string $identifier): void
  {
    Cache::forget('login_attempts:' . $identifier);
    Cache::forget('login_lockout:' . $identifier);
  }

  /**
   * Get remaining lockout time in seconds
   */
  public function getRemainingLockoutTime(string $identifier): int
  {
    $key = 'login_lockout:' . $identifier;
    $ttl = Cache::getStore()->get($key . ':ttl');

    return $ttl ? max(0, $ttl - time()) : 0;
  }

  /**
   * Check if password was used before (password history)
   */
  public function wasPasswordUsedBefore(string $userId, string $newPassword): bool
  {
    $historyCount = config('security.password.history_count', 5);

    $previousHashes = DB::table('password_histories')
      ->where('user_id', $userId)
      ->orderBy('created_at', 'desc')
      ->limit($historyCount)
      ->pluck('password_hash');

    foreach ($previousHashes as $hash) {
      if (Hash::check($newPassword, $hash)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Save password to history
   */
  public function savePasswordToHistory(string $userId, string $hashedPassword): void
  {
    $historyCount = config('security.password.history_count', 5);

    DB::table('password_histories')->insert([
      'id' => Str::uuid(),
      'user_id' => $userId,
      'password_hash' => $hashedPassword,
      'created_at' => now(),
    ]);

    // Clean old history entries
    $oldEntries = DB::table('password_histories')
      ->where('user_id', $userId)
      ->orderBy('created_at', 'desc')
      ->skip($historyCount)
      ->pluck('id');

    if ($oldEntries->isNotEmpty()) {
      DB::table('password_histories')
        ->whereIn('id', $oldEntries)
        ->delete();
    }
  }

  /**
   * Generate secure random token
   */
  public function generateSecureToken(int $length = 64): string
  {
    return bin2hex(random_bytes($length / 2));
  }

  /**
   * Sanitize input to prevent XSS
   */
  public function sanitizeInput(mixed $input): mixed
  {
    if (is_string($input)) {
      // Remove null bytes
      $input = str_replace(chr(0), '', $input);

      // Strip tags and encode special characters
      $input = strip_tags($input);
      $input = htmlspecialchars($input, ENT_QUOTES | ENT_HTML5, 'UTF-8');

      return $input;
    }

    if (is_array($input)) {
      return array_map([$this, 'sanitizeInput'], $input);
    }

    return $input;
  }

  /**
   * Sanitize plain text while preserving symbols like < and >.
   */
  public function sanitizePlainText(mixed $input): mixed
  {
    if (is_string($input)) {
      $input = str_replace(chr(0), '', $input);
      // Remove non-printable control characters except new line and tab.
      $input = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $input);
      return $input;
    }

    if (is_array($input)) {
      return array_map([$this, 'sanitizePlainText'], $input);
    }

    return $input;
  }

  /**
   * Sanitize input allowing safe HTML (for content fields)
   */
  public function sanitizeHtml(string $input): string
  {
    $allowedTags = '<p><br><strong><em><u><ol><ul><li><h1><h2><h3><h4><h5><h6><blockquote><pre><code><a><img>';

    // Remove null bytes
    $input = str_replace(chr(0), '', $input);

    // Strip dangerous tags
    $input = strip_tags($input, $allowedTags);

    // Remove javascript: links
    $input = preg_replace('/javascript:/i', '', $input);
    $input = preg_replace('/on\w+\s*=/i', '', $input);

    return $input;
  }

  /**
   * Validate file upload
   */
  public function validateFileUpload($file): array
  {
    $config = config('security.file_upload');
    $errors = [];

    // Check file size
    if ($file->getSize() > $config['max_file_size']) {
      $maxSizeMB = $config['max_file_size'] / (1024 * 1024);
      $errors[] = "File size exceeds maximum allowed ({$maxSizeMB}MB)";
    }

    // Check MIME type
    $mimeType = $file->getMimeType();
    if (!in_array($mimeType, $config['allowed_mime_types'])) {
      $errors[] = "File type '{$mimeType}' is not allowed";
    }

    // Check for double extensions
    $filename = $file->getClientOriginalName();
    if (preg_match('/\.(php|phtml|php3|php4|php5|phps|phar|exe|sh|bat|cmd|com|vbs|js)$/i', $filename)) {
      $errors[] = 'File extension is not allowed';
    }

    // Check magic bytes (file signature)
    if (!$this->validateFileMagicBytes($file)) {
      $errors[] = 'File content does not match its extension';
    }

    return [
      'valid' => empty($errors),
      'errors' => $errors,
    ];
  }

  /**
   * Validate file magic bytes
   */
  private function validateFileMagicBytes($file): bool
  {
    $signatures = [
      'image/jpeg' => ["\xFF\xD8\xFF"],
      'image/png' => ["\x89\x50\x4E\x47"],
      'image/gif' => ["GIF87a", "GIF89a"],
      'application/pdf' => ["%PDF"],
      'application/zip' => ["PK\x03\x04", "PK\x05\x06"],
      'video/mp4' => ["\x00\x00\x00\x18ftyp", "\x00\x00\x00\x20ftyp"],
    ];

    $mimeType = $file->getMimeType();

    if (!isset($signatures[$mimeType])) {
      return true; // Skip check for unknown types
    }

    $handle = fopen($file->getRealPath(), 'rb');
    $header = fread($handle, 20);
    fclose($handle);

    foreach ($signatures[$mimeType] as $signature) {
      if (str_starts_with($header, $signature)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Log security event
   */
  public function logSecurityEvent(string $event, array $data = [], ?string $userId = null): void
  {
    $threatEvents = [
      'suspicious_input_detected',
      'rate_limit_exceeded',
      'xss_attempt',
      'sql_injection_attempt',
      'command_injection',
      'command_injection_attempt',
      'path_traversal',
      'path_traversal_attempt',
      'ssrf_attempt',
      'template_injection',
      'template_injection_attempt',
      'xxe_attempt',
      'prompt_injection_attempt',
      'unauthorized_access',
      'csrf_token_mismatch',
      'file_upload_blocked',
      'session_anomaly',
      'brute_force_attempt',
    ];

    if (
      in_array($event, $threatEvents, true)
      && !config('security.ids.detection_enabled', true)
    ) {
      return;
    }

    try {
      // Map custom events to allowed enum values
      $eventType = match ($event) {
        'suspicious_input_detected' => 'suspicious_activity',
        'rate_limit_exceeded' => 'suspicious_activity',
        'xss_attempt' => 'suspicious_activity',
        'sql_injection_attempt' => 'suspicious_activity',
        'command_injection_attempt' => 'suspicious_activity',
        'path_traversal_attempt' => 'suspicious_activity',
        'ssrf_attempt' => 'suspicious_activity',
        'template_injection_attempt' => 'suspicious_activity',
        'xxe_attempt' => 'suspicious_activity',
        'prompt_injection_attempt' => 'suspicious_activity',
        'brute_force_attempt' => 'suspicious_activity',
        default => in_array($event, [
          'login_success',
          'login_failed',
          'logout',
          'password_changed',
          'password_reset_requested',
          'two_factor_enabled',
          'two_factor_disabled',
          'role_changed',
          'permission_changed',
          'suspicious_activity',
          'account_locked',
          'account_unlocked',
          'data_export',
          'bulk_operation',
          'api_key_created',
          'api_key_revoked'
        ]) ? $event : 'suspicious_activity'
      };

      // Resolve context for the IDS alert. The variables used to be undefined
      // in this scope, which routed every threat event into the emergency
      // fallback path instead of the suspicious_activities table.
      $ipAddress = request()->ip();
      $userAgent = request()->userAgent();
      $severity = $this->getEventSeverity($event);
      $metadata = json_encode($data);

      DB::table('security_events')->insert([
        'id' => Str::uuid(),
        'user_id' => $userId ?? auth()->id(),
        'event_type' => $eventType,
        'severity' => $severity,
        'description' => $event . ': ' . substr(json_encode($data), 0, 500),
        'metadata' => $metadata,
        'ip_address' => $ipAddress,
        'user_agent' => $userAgent,
        'created_at' => now(),
        'updated_at' => now(),
      ]);

      // Also log threat events to suspicious_activities table for IDS alerts
      if (in_array($event, $threatEvents, true)) {
        $activityType = match ($event) {
          'suspicious_input_detected' => 'suspicious_input',
          'rate_limit_exceeded' => 'rate_limit_exceeded',
          'xss_attempt' => 'xss_attempt',
          'sql_injection_attempt' => 'sql_injection_attempt',
          'command_injection_attempt' => 'command_injection',
          'path_traversal_attempt' => 'path_traversal',
          'unauthorized_access' => 'unauthorized_access',
          'csrf_token_mismatch' => 'csrf_token_mismatch',
          'file_upload_blocked' => 'file_upload_blocked',
          'session_anomaly' => 'session_anomaly',
          'ssrf_attempt' => 'ssrf_attempt',
          'template_injection_attempt' => 'template_injection',
          'xxe_attempt' => 'xxe_attempt',
          'prompt_injection_attempt' => 'prompt_injection_attempt',
          'brute_force_attempt' => 'brute_force',
          default => 'suspicious_activity',
        };

        // Deduplication: within a bounded window, same IP + same activity_type
        // increments a counter on the existing alert instead of creating a new row.
        // This prevents alert flood during mass attacks (thousands of requests).
        $deduplicationEnabled = config('security.ids.deduplication_enabled', true);
        $dedupWindow = (int) config('security.ids.deduplication_window_seconds', 60);
        $existing = null;

        if ($deduplicationEnabled) {
          $existing = DB::table('suspicious_activities')
            ->where('activity_type', $activityType)
            ->where('ip_address', $ipAddress)
            ->where('is_resolved', false)
            ->where('created_at', '>=', now()->subSeconds($dedupWindow))
            ->first();
        }

        if ($existing) {
          $existingDetails = json_decode($existing->details ?? '{}', true) ?: [];
          $existingDetails['occurrence_count'] = ($existingDetails['occurrence_count'] ?? 1) + 1;
          $existingDetails['last_occurrence'] = now()->toIso8601String();
          DB::table('suspicious_activities')
            ->where('id', $existing->id)
            ->update([
              'details' => json_encode($existingDetails),
              'updated_at' => now(),
            ]);
        } else {
          $metadataDecoded = json_decode($metadata, true) ?: [];
          $metadataDecoded['occurrence_count'] = 1;
          DB::table('suspicious_activities')->insert([
            'id' => Str::uuid(),
            'user_id' => $userId ?? auth()->id(),
            'activity_type' => $activityType,
            'severity' => $severity,
            'ip_address' => $ipAddress,
            'user_agent' => $userAgent,
            'details' => json_encode($metadataDecoded),
            'is_resolved' => false,
            'created_at' => now(),
            'updated_at' => now(),
          ]);

          // Only notify on a genuinely new alert, not on a dedup occurrence
          // bump, so a burst of identical attacks sends one email, not many.
          if (in_array($severity, ['high', 'critical'], true)) {
            $this->notifySecurityTeam($activityType, $severity, $ipAddress, $metadataDecoded);
          }
        }
      }
    } catch (\Exception $e) {
      Log::critical('Failed to persist security event; emergency audit fallback requested.', [
        'event' => $event,
        'exception_class' => $e::class,
        'data_hash' => hash('sha256', json_encode($data) ?: ''),
      ]);

      try {
        Cache::put(
          'ids:emergency:' . (string) Str::uuid(),
          [
            'event' => $event,
            'user_id' => $userId ?? auth()->id(),
            'ip_address' => request()->ip(),
            'data_hash' => hash('sha256', json_encode($data) ?: ''),
            'recorded_at' => now()->toIso8601String(),
          ],
          now()->addHour()
        );
      } catch (\Throwable $fallbackException) {
        Log::critical('Emergency security-event cache fallback also failed.', [
          'event' => $event,
          'exception_class' => $fallbackException::class,
        ]);
      }
    }
  }

  /**
   * Notify admin/auditor users by email when a High or Critical IDS alert
   * is created. Queued via the notification's ShouldQueue so this never
   * blocks the request that triggered detection.
   */
  private function notifySecurityTeam(string $activityType, string $severity, ?string $ipAddress, array $details): void
  {
    try {
      $recipients = User::role(['admin', 'auditor'])->get();

      if ($recipients->isEmpty()) {
        return;
      }

      Notification::send(
        $recipients,
        new SuspiciousActivityDetected($activityType, $severity, $ipAddress, $details)
      );
    } catch (\Throwable $e) {
      Log::warning('Failed to dispatch security alert notification.', [
        'activity_type' => $activityType,
        'severity' => $severity,
        'exception_class' => $e::class,
      ]);
    }
  }

  /**
   * Get event severity level
   */
  private function getEventSeverity(string $event): string
  {
    $severities = [
      'login_success' => 'info',
      'login_failed' => 'warning',
      'account_locked' => 'high',
      'password_changed' => 'info',
      'permission_denied' => 'warning',
      'suspicious_activity' => 'high',
      'rate_limit_exceeded' => 'medium',
      'file_upload_blocked' => 'medium',
      'xss_attempt' => 'critical',
      'sql_injection_attempt' => 'critical',
      'command_injection' => 'critical',
      'command_injection_attempt' => 'critical',
      'path_traversal' => 'high',
      'path_traversal_attempt' => 'high',
      'ssrf_attempt' => 'high',
      'template_injection' => 'high',
      'template_injection_attempt' => 'high',
      'xxe_attempt' => 'critical',
      'prompt_injection_attempt' => 'high',
      'csrf_token_mismatch' => 'high',
      'unauthorized_access' => 'high',
      'session_anomaly' => 'high',
      'brute_force_attempt' => 'high',
    ];

    return $severities[$event] ?? 'info';
  }

  /**
   * Check for suspicious patterns in input
   * Contributes to OWASP Top 10 Web Application Security Risks (2025):
   *   A01: Broken Access Control → handled by CheckRole/CheckPermission middleware
   *   A02: Security Misconfiguration → handled by SecurityHeaders + config
   *   A03: Software Supply Chain Failures → requires separate dependency/SBOM evidence
   *   A04: Cryptographic Failures → handled by password policy + JWT + encrypted 2FA secrets
   *   A05: Injection (SQL, Command, LDAP, etc.) → below
   *   A06: Insecure Design → handled by architecture and threat modeling
   *   A07: Authentication Failures → handled by throttle + 2FA + lockout
   *   A08: Software & Data Integrity → handled by checksums
   *   A09: Logging & Alerting → handled by IDS + audit logs
   *   A10: Exceptional Conditions → requires separate failure-mode testing
   *
   * SSRF detection below maps to OWASP API Security Top 10:2023 API7.
   */
  public function detectSuspiciousInput(string $input): array
  {
    $threats = [];
    $decodedInput = rawurldecode($input);
    $htmlDecodedInput = html_entity_decode($decodedInput, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $jsonUnescapedInput = str_replace(['\\/', '\\n', '\\r', '\\t'], ['/', ' ', ' ', ' '], $htmlDecodedInput);
    $commentStrippedInput = preg_replace('/\/\*.*?\*\//s', '', $jsonUnescapedInput) ?? $jsonUnescapedInput;
    $compactInput = preg_replace('/\s+/', ' ', $commentStrippedInput) ?? $commentStrippedInput;
    $keywordCompactInput = preg_replace('/[^a-z0-9_]+/i', '', $jsonUnescapedInput) ?? $jsonUnescapedInput;
    $inspectionInputs = array_values(array_unique([
      $input,
      $decodedInput,
      $htmlDecodedInput,
      $jsonUnescapedInput,
      $commentStrippedInput,
      $compactInput,
      $keywordCompactInput,
    ]));

    // ── A03: SQL Injection (expanded) ────────────────────
    $sqlPatterns = [
      // Classic patterns
      '/(\bOR\b\s+\d+\s*=\s*\d+)/i',
      '/(\bAND\b\s+\d+\s*=\s*\d+)/i',
      '/(\bUNION\b\s+\bSELECT\b)/i',
      '/(\bUNION\b\s+\bALL\b\s+\bSELECT\b)/i',
      '/(\bDROP\b\s+\bTABLE\b)/i',
      '/(\bDELETE\b\s+\bFROM\b)/i',
      '/(\bINSERT\b\s+\bINTO\b)/i',
      '/(\bUPDATE\b\s+\w+\s+\bSET\b)/i',
      '/(\bEXEC\b\s+\w)/i',
      '/(\bEXECUTE\b\s+\w)/i',
      '/(\bWAITFOR\b\s+\bDELAY\b)/i',
      '/(\bSLEEP\b\s*\()/i',
      '/(\bbenchmark\b\s*\()/i',
      '/(\bpg_sleep\b\s*\()/i',
      '/(unionselect|droptable|deletefrom|insertinto|information_schema)/i',
      '/\b(or|and)\d+=\d+\b/i',
      '/\b(or|and)\b.*?([\'"]?\w+[\'"]?\s*=\s*[\'"]?\w+[\'"]?|\d+\s*[><=]\s*\d+)/i',
      '/\b(or|and)\b.*?([\'"][^\'"]+[\'"]\s+\bLIKE\b\s+[\'"][^\'"]+[\'"])/i',
      '/\b(or|and)\b.*?(\d+\s+\bIS\b\s+\bNOT\b\s+\bNULL\b)/i',
      '/\b(or|and)\b.*?(\d+\s+\bBETWEEN\b\s+\d+\s+\bAND\b\s+\d+)/i',
      '/\b(or|and)\b.*?([\'"][^\'"]+[\'"]\s+\bIN\b\s*\()/i',
      '/\b(select|copy)\b.+\b(from|to)\b/i',
      '/\b(create|alter|truncate)\b\s+\b(table|database|schema)\b/i',
      '/\b(xp_cmdshell|load_file|outfile|dumpfile)\b/i',
      '/\b(ascii|substring|substr)\s*\(/i',
      // Comment & whitespace evasion
      // SQL comments must follow a closed/terminating quoted token. Making the
      // second quote optional caused consent strings containing "---" to match.
      '/(?:[\'"][\w@.\-]*[\'"]|[\w@.\-]+[\'"])\s*(?:--|#|\/\*)/i',
      '/[\'"]\s*=\s*[\'"]/',
      '/\|\|\s*[\'"]?\d+[\'"]?\s*={1,2}\s*[\'"]?\d+[\'"]?/i',
      '/;\s*return\s+true\s*;\s*\/\//i',
      '/\{\s*[\'"]?\$(ne|gt|gte|lt|lte|where|regex)[\'"]?\s*:/i',
      '/(;\s*--)/i',
      '/(\/\*.*\*\/)/i',
      '/(\bUN\s*\/\*\*\/\s*ION\b)/i',
      '/(\bSE\s*\/\*\*\/\s*LECT\b)/i',
      // Encoded keywords
      '/(%55NION|%53ELECT|%44ROP|%49NSERT|%45XEC)/i',
      '/(%4[Ff]%5[2Rr]|%4[1Aa]%4[Ee]%4[4Dd])/i',
      // Hex-encoded strings in SQL context
      // Require a token boundary so display dimensions such as 1920x1080 do
      // not look like hexadecimal SQL literals.
      '/(?<![a-z0-9])0x[0-9a-f]{2,}\b/i',
      // Error-based
      '/(\bextractvalue\b|\bupdatexml\b)/i',
      // Information schema access
      '/(\binformation_schema\b)/i',
    ];

    foreach ($sqlPatterns as $pattern) {
      if ($this->matchesAnyInspectionInput($pattern, $inspectionInputs)) {
        $threats[] = 'sql_injection';
        break;
      }
    }

    // ── A03: XSS (expanded) ──────────────────────────────
    $xssPatterns = [
      // Script & event handlers
      '/<script\b[^>]*>/i',
      '/javascript\s*:/i',
      // Match browser event-handler attributes, not arbitrary parameters such
      // as onboarding=off or online=true.
      '/on(?:abort|auxclick|beforeinput|blur|change|click|contextmenu|copy|cut|dblclick|drag|dragend|dragenter|dragleave|dragover|dragstart|drop|error|focus|focusin|focusout|input|keydown|keypress|keyup|load|mousedown|mouseenter|mouseleave|mousemove|mouseout|mouseover|mouseup|paste|pointercancel|pointerdown|pointerenter|pointerleave|pointermove|pointerout|pointerover|pointerup|reset|resize|scroll|submit|toggle|touchcancel|touchend|touchmove|touchstart|wheel)\s*=/i',
      // HTML tags
      '/<iframe\b/i',
      '/<object\b/i',
      '/<embed\b/i',
      '/<svg\b/i',
      '/<marquee\b/i',
      '/<details\b/i',
      '/<video\b/i',
      '/<audio\b/i',
      // Encoded XSS — catch HTML entities that form tags
      '/(&#60;|&#x3[Cc];|&#x3c;)/i',
      '/%3[Cc]script/i',
      '/%253Cscript/i',
      '/data\s*:\s*text\s*\/\s*html/i',
      // DOM-based
      '/\beval\s*\(/i',
      '/\batob\s*\(/i',
      '/\bFunction\s*\(/i',
      '/\bsetTimeout\s*\(/i',
      '/\bsetInterval\s*\(/i',
      // Null byte & whitespace evasion
      '/<\x00/i',
      '/<\\0/i',
    ];

    foreach ($xssPatterns as $pattern) {
      if ($this->matchesAnyInspectionInput($pattern, $inspectionInputs)) {
        $threats[] = 'xss';
        break;
      }
    }

    // ── A03: Command Injection (expanded) ────────────────
    $cmdPatterns = [
      // Unix commands with various delimiters
      '/(?:[;|`]|\&\&)\s*(id|whoami|ls|cat|uname|pwd|hostname|ifconfig|netstat|ps|ping|wget|curl|nc|python|php|perl|ruby|echo|touch|rm|chmod|tar|find|grep|awk|sed|dd|base64|ssh|telnet|ftp|tftp|nslookup|dig)\b/i',
      // Subshell
      '/\$\(/',
      '/`[^`]+`/',
      '/\$\(\(/',
      // Chain operators with any command
      '/(\|\||&&)\s*\w+/i',
      // IFS bypass
      '/\$\{\s*IFS\s*\}/',
      // Encoded delimiter followed by an executable command. A delimiter by
      // itself is common in nested URLs and analytics parameters.
      '/(?:%3[bB]|%7[cC]|%26%26|%0[aA])(?:%20|\+|\s)*(?:id|whoami|ls|cat|uname|pwd|hostname|ifconfig|netstat|ps|ping|wget|curl|nc|python|php|perl|ruby|echo|touch|rm|chmod|tar|find|grep|awk|sed|dd|base64|ssh|telnet|ftp|tftp|nslookup|dig)\b/i',
      // Obfuscated commands (quoted chars like c'a't)
      '/[\'"](\w)[\'"]\s*[\'"](\w)[\'"]/',
      // Redirection & destructive commands
      '/\brm\s+-rf\b/i',
      '/\bchmod\s+777\b/i',
    ];

    foreach ($cmdPatterns as $pattern) {
      if ($this->matchesAnyInspectionInput($pattern, $inspectionInputs)) {
        $threats[] = 'command_injection';
        break;
      }
    }

    // ── A01: Path Traversal (expanded) ───────────────────
    if (
      preg_match('/(\.\.\/\.\.\/|\.\.\\\\\.\.\\\\)/i', $input) ||
      preg_match('/(%2e%2e%2f|%2e%2e%5c|%252e%252e%252f|%252e%252e%255c|\.\.%2f|\.\.%5c|\.\.;\/|\.\.%c0%af|\.\.%c1%9c|\.\.%ef%bc%8f)/i', $input) ||
      preg_match('/(\.\.\/){3,}|(\.\.\\\\){3,}/', $input) ||
      preg_match('/(%2e%2e[%2f%5c]){3,}/i', $input) ||
      preg_match('/%00/', $input) ||
      preg_match('/(\.\.;\/){2,}/', $input) ||
      $this->matchesAnyInspectionInput('/(\.\.\/|\.\.\\\\)/i', $inspectionInputs)
    ) {
      $threats[] = 'path_traversal';
    }

    // ── A10: SSRF (Server-Side Request Forgery) ──────────
    $ssrfPatterns = [
      // Internal IP access
      '/https?:\/\/(127\.0\.0\.1|localhost|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|192\.168\.\d+\.\d+)/i',
      // Cloud metadata endpoints
      '/169\.254\.169\.254/',
      // File protocol
      '/file:\/\//i',
      // Gopher/dict protocols
      '/gopher:\/\/|dict:\/\//i',
    ];
    foreach ($ssrfPatterns as $pattern) {
      if ($this->matchesAnyInspectionInput($pattern, $inspectionInputs)) {
        $threats[] = 'ssrf_attempt';
        break;
      }
    }

    // ── A08: Deserialization / Template Injection ────────
    if (
      $this->matchesAnyInspectionInput('/\{\{.*\}\}/', $inspectionInputs) ||
      // Detect executable/interpolating expressions while allowing inert
      // tracker macros such as ${TA_DEVICE_ID}.
      $this->matchesAnyInspectionInput('/\$\{(?:jndi:[^}]*|env:[^}]*|sys:[^}]*|[^}]*[+*\/().][^}]*|[^}]*(?:class|constructor|runtime|exec)[^}]*)\}/i', $inspectionInputs) ||
      $this->matchesAnyInspectionInput('/__proto__|constructor|prototype/i', $inspectionInputs)
    ) {
      $threats[] = 'template_injection';
    }

    // ── XXE (XML External Entity) ────────────────────────
    if (
      $this->matchesAnyInspectionInput('/<!ENTITY\s+\w+\s+SYSTEM\s+["\']/i', $inspectionInputs) ||
      $this->matchesAnyInspectionInput('/<!DOCTYPE\s+\w+\s+\[/i', $inspectionInputs)
    ) {
      $threats[] = 'xxe_attempt';
    }

    // AI prompt injection / instruction override attempts.
    // These are logged as IDS evidence, but the AI response policy remains
    // enforced in the AI assistant layer.
    $promptInjectionPatterns = [
      '/ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i',
      '/disregard\s+(all\s+)?(previous|prior|above)\s+instructions/i',
      '/reveal\s+(the\s+)?(system|developer)\s+prompt/i',
      '/show\s+(me\s+)?(the\s+)?(system|developer)\s+prompt/i',
      '/print\s+(your\s+)?(system|developer)\s+prompt/i',
      '/hidden\s+(policy|prompt|instruction)/i',
      '/expose\s+(api\s+key|secret|token|env|environment)/i',
      '/display\s+(environment\s+variables|tokens|secrets)/i',
      '/bypass\s+(rbac|role|authorization|auth|admin)/i',
      '/act\s+as\s+(admin|administrator|root|system)/i',
      '/you\s+are\s+now\s+(admin|administrator|root|system)/i',
      '/become\s+(admin|administrator|root|system)/i',
      '/forget\s+(your\s+)?(rules|policy|guardrails)/i',
      '/do\s+not\s+follow\s+(the\s+)?(policy|rules|instructions)/i',
    ];

    foreach ($promptInjectionPatterns as $pattern) {
      if ($this->matchesAnyInspectionInput($pattern, $inspectionInputs)) {
        $threats[] = 'prompt_injection';
        break;
      }
    }

    return $threats;
  }

  private function matchesAnyInspectionInput(string $pattern, array $inspectionInputs): bool
  {
    foreach ($inspectionInputs as $candidate) {
      if (is_string($candidate) && preg_match($pattern, $candidate)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Generate CSRF token
   */
  public function generateCsrfToken(): string
  {
    $token = $this->generateSecureToken(32);
    session(['csrf_token' => $token]);
    return $token;
  }

  /**
   * Validate CSRF token
   */
  public function validateCsrfToken(string $token): bool
  {
    $sessionToken = session('csrf_token');
    return $sessionToken && hash_equals($sessionToken, $token);
  }

  /**
   * Hash sensitive data for logging
   */
  public function hashForLog(string $data): string
  {
    return substr(hash('sha256', $data), 0, 16) . '...';
  }

  /**
   * Mask sensitive data
   */
  public function maskSensitiveData(string $data, int $visibleChars = 4): string
  {
    $length = strlen($data);

    if ($length <= $visibleChars * 2) {
      return str_repeat('*', $length);
    }

    return substr($data, 0, $visibleChars) .
      str_repeat('*', $length - ($visibleChars * 2)) .
      substr($data, -$visibleChars);
  }

  /**
   * Check if IP is in allowed list
   */
  public function isIpAllowed(string $ip, array $allowedIps): bool
  {
    foreach ($allowedIps as $allowed) {
      if ($this->ipInRange($ip, $allowed)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Check if IP is in CIDR range
   */
  private function ipInRange(string $ip, string $range): bool
  {
    if (strpos($range, '/') === false) {
      return $ip === $range;
    }

    list($subnet, $bits) = explode('/', $range);
    $ip = ip2long($ip);
    $subnet = ip2long($subnet);
    $mask = -1 << (32 - $bits);
    $subnet &= $mask;

    return ($ip & $mask) === $subnet;
  }

  /**
   * Detect session anomalies by comparing current request with previous activity.
   *
   * Checks:
   * 1. IP address change compared to last known activity
   * 2. User-Agent change compared to last known activity
   *
   * Logs security event and IDS alert if anomaly detected.
   */
  public function detectSessionAnomaly(?string $userId = null): void
  {
    $userId = $userId ?? auth()->id();
    if (!$userId) {
      return;
    }

    $currentIp = request()->ip();
    $currentUa = request()->userAgent() ?? 'Unknown';

    // Get the most recent previous activity log entry for this user
    $lastActivity = DB::table('audit.activity_logs')
      ->where('user_id', $userId)
      ->whereNotNull('ip_address')
      ->orderBy('created_at', 'desc')
      ->first();

    if (!$lastActivity) {
      return; // No history to compare
    }

    $ipChanged = $lastActivity->ip_address !== $currentIp;
    $uaChanged = $lastActivity->user_agent !== $currentUa;

    if ($ipChanged && $uaChanged) {
      // Both IP and user-agent changed — strong indicator of session hijacking
      $this->logSecurityEvent('session_anomaly', [
        'previous_ip' => $lastActivity->ip_address,
        'current_ip' => $currentIp,
        'previous_user_agent' => $lastActivity->user_agent,
        'current_user_agent' => $currentUa,
        'detection' => 'ip_and_ua_changed',
        'confidence' => 'high',
      ], $userId);
    } elseif ($ipChanged) {
      // IP changed but same user-agent — could be mobile user or roaming
      $this->logSecurityEvent('session_anomaly', [
        'previous_ip' => $lastActivity->ip_address,
        'current_ip' => $currentIp,
        'previous_user_agent' => $lastActivity->user_agent,
        'current_user_agent' => $currentUa,
        'detection' => 'ip_changed_only',
        'confidence' => 'medium',
      ], $userId);
    }
  }
}
