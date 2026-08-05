param(
  [switch]$ClearCache
)

$ErrorActionPreference = "Stop"

$ApiBase = "http://localhost:8000/api"
$ApiV1 = "$ApiBase/v1"
$Frontend = "http://localhost:5173"
$AiBase = "http://localhost:8001"

$Checks = New-Object System.Collections.Generic.List[object]
$TemporaryTwoFactorSessions = New-Object System.Collections.Generic.List[object]
$TemporaryStudent = $null

function Add-Check {
  param([string]$Name, [bool]$Ok, [string]$Detail = "")
  $Checks.Add([pscustomobject]@{ Name = $Name; Ok = $Ok; Detail = $Detail }) | Out-Null
  $mark = if ($Ok) { "PASS" } else { "FAIL" }
  Write-Host "[$mark] $Name $Detail"
}

function Invoke-Json {
  param(
    [string]$Method = "GET",
    [string]$Uri,
    [hashtable]$Headers = @{},
    $Body = $null
  )

  $params = @{
    Method = $Method
    Uri = $Uri
    Headers = $Headers
    TimeoutSec = 90
  }

  if ($null -ne $Body) {
    $params.ContentType = "application/json"
    $params.Body = ($Body | ConvertTo-Json -Depth 8)
  }

  Invoke-RestMethod @params
}

function First-Value {
  param([object[]]$Values)

  foreach ($value in $Values) {
    if ($null -ne $value -and "$value" -ne "") {
      return $value
    }
  }

  return $null
}

function ConvertFrom-Base32 {
  param([string]$Value)

  $alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
  $buffer = 0
  $bitsInBuffer = 0
  $bytes = New-Object System.Collections.Generic.List[byte]

  foreach ($character in $Value.ToUpperInvariant().Replace("=", "").ToCharArray()) {
    $index = $alphabet.IndexOf($character)
    if ($index -lt 0) {
      throw "Invalid Base32 character in temporary 2FA secret"
    }

    $buffer = (($buffer -shl 5) -bor $index)
    $bitsInBuffer += 5
    while ($bitsInBuffer -ge 8) {
      $bitsInBuffer -= 8
      $bytes.Add([byte](($buffer -shr $bitsInBuffer) -band 0xff)) | Out-Null
      if ($bitsInBuffer -eq 0) {
        $buffer = 0
      } else {
        $buffer = $buffer -band ((1 -shl $bitsInBuffer) - 1)
      }
    }
  }

  return $bytes.ToArray()
}

function Get-Totp {
  param([string]$Secret)

  $counter = [int64][math]::Floor(
    ([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()) / 30
  )
  $counterBytes = [BitConverter]::GetBytes($counter)
  if ([BitConverter]::IsLittleEndian) {
    [Array]::Reverse($counterBytes)
  }

  $hmac = [System.Security.Cryptography.HMACSHA1]::new(
    (ConvertFrom-Base32 $Secret)
  )
  try {
    $hash = $hmac.ComputeHash($counterBytes)
  } finally {
    $hmac.Dispose()
  }

  $offset = $hash[$hash.Length - 1] -band 0x0f
  $binary = (($hash[$offset] -band 0x7f) -shl 24) -bor
    (($hash[$offset + 1] -band 0xff) -shl 16) -bor
    (($hash[$offset + 2] -band 0xff) -shl 8) -bor
    ($hash[$offset + 3] -band 0xff)

  return ($binary % 1000000).ToString("D6")
}

function Enable-TemporarySmokeTwoFactor {
  param(
    [string]$Token,
    [string]$Password,
    [string]$Role
  )

  $headers = Auth-Headers $Token
  $setup = Invoke-Json -Method POST -Uri "$ApiV1/profile/2fa/setup" -Headers $headers
  $secret = [string]$setup.data.manual_entry_key
  if (-not $secret) {
    throw "2FA setup did not return a manual entry key for $Role"
  }

  $otp = Get-Totp $secret
  $confirmation = Invoke-Json -Method POST -Uri "$ApiV1/profile/2fa/confirm" -Headers $headers -Body @{
    otp = $otp
  }
  if ($confirmation.data.two_factor_enabled -ne $true) {
    throw "2FA confirmation failed for $Role"
  }

  $TemporaryTwoFactorSessions.Add([pscustomobject]@{
    Token = $Token
    Password = $Password
    Secret = $secret
    Role = $Role
  }) | Out-Null
}

function Try-Login {
  param(
    [array]$Candidates,
    [string]$Role
  )

  foreach ($candidate in $Candidates) {
    try {
      $result = Invoke-Json -Method POST -Uri "$ApiV1/auth/login" -Body @{
        email = $candidate.Email
        password = $candidate.Password
      }

      if (
        $result.data.requires_2fa -eq $true -and
        [bool]$result.data.challenge_id
      ) {
        Add-Check "login:$Role" $true "$($candidate.Email) (2FA challenge enforced)"
        return $null
      }

      $token = First-Value @($result.data.token, $result.data.access_token, $result.token, $result.access_token)
      if ($token) {
        if ($result.data.requires_2fa_setup -eq $true) {
          Enable-TemporarySmokeTwoFactor `
            -Token $token `
            -Password $candidate.Password `
            -Role $Role
        }
        Add-Check "login:$Role" $true $candidate.Email
        Start-Sleep -Milliseconds 900
        return $token
      }
    } catch {
      Start-Sleep -Milliseconds 900
    }
  }

  Add-Check "login:$Role" $false "no working seed credential"
  return $null
}

function Auth-Headers {
  param([string]$Token)
  @{ Authorization = "Bearer $Token" }
}

function New-TemporarySmokeStudent {
  $email = "smoke.student.$([Guid]::NewGuid().ToString('N'))@smoke.invalid"
  $password = "Smoke@$([Guid]::NewGuid().ToString('N').Substring(0, 12))#9"
  $env:SMOKE_STUDENT_EMAIL = $email
  $env:SMOKE_STUDENT_PASSWORD = $password

  $provision = @'
<?php
use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Role;

require '/var/www/html/vendor/autoload.php';
$app = require '/var/www/html/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (! app()->environment(['local', 'testing'])) {
    fwrite(STDERR, "Temporary smoke fixtures are restricted to local/testing.\n");
    exit(2);
}
User::$logDisabled = true;
$user = User::create([
    'name' => 'Temporary Smoke Student',
    'email' => getenv('SMOKE_STUDENT_EMAIL'),
    'password' => Hash::make(getenv('SMOKE_STUDENT_PASSWORD')),
    'status' => 'active',
    'email_verified_at' => now(),
    'password_changed_at' => now(),
]);
Role::findOrCreate('student', 'api');
$user->assignRole('student');
echo json_encode(['id' => $user->id, 'email' => $user->email]);
'@

  try {
    $raw = $provision | docker compose exec -T `
      -e "SMOKE_STUDENT_EMAIL=$email" `
      -e "SMOKE_STUDENT_PASSWORD=$password" `
      backend php
    $created = $raw | ConvertFrom-Json
    return [pscustomobject]@{
      Id = [string]$created.id
      Email = $email
      Password = $password
    }
  } finally {
    Remove-Item Env:SMOKE_STUDENT_EMAIL -ErrorAction SilentlyContinue
    Remove-Item Env:SMOKE_STUDENT_PASSWORD -ErrorAction SilentlyContinue
  }
}

function Remove-TemporarySmokeStudent {
  param([string]$StudentId)

  $env:SMOKE_STUDENT_ID = $StudentId
  $cleanup = @'
<?php
use App\Models\User;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require '/var/www/html/vendor/autoload.php';
$app = require '/var/www/html/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();
if (! app()->environment(['local', 'testing'])) {
    fwrite(STDERR, "Temporary smoke cleanup is restricted to local/testing.\n");
    exit(2);
}
User::$logDisabled = true;
$id = getenv('SMOKE_STUDENT_ID');
DB::transaction(function () use ($id) {
    DB::table('model_has_roles')->where('model_id', $id)->delete();
    User::withTrashed()->whereKey($id)->first()?->forceDelete();
});
echo json_encode(['deleted' => true]);
'@

  try {
    $raw = $cleanup | docker compose exec -T `
      -e "SMOKE_STUDENT_ID=$StudentId" `
      backend php
    return ($raw | ConvertFrom-Json).deleted -eq $true
  } finally {
    Remove-Item Env:SMOKE_STUDENT_ID -ErrorAction SilentlyContinue
  }
}

if ($ClearCache) {
  docker compose exec -T backend php artisan cache:clear | Out-Null
  Add-Check "laravel cache clear" $true
}

try {
  $health = Invoke-Json -Uri "$ApiBase/health"
  Add-Check "backend health" ($health.status -eq "ok") $health.service
} catch {
  Add-Check "backend health" $false $_.Exception.Message
}

try {
  $frontendResponse = Invoke-WebRequest -Uri $Frontend -UseBasicParsing -TimeoutSec 30
  Add-Check "frontend html" ($frontendResponse.StatusCode -eq 200) "HTTP $($frontendResponse.StatusCode)"
} catch {
  Add-Check "frontend html" $false $_.Exception.Message
}

try {
  $excelImportAsset = docker compose exec -T frontend sh -lc `
    "grep -l 'Template Excel' /usr/share/nginx/html/assets/UsersManagementPage-*.js | head -n 1"
  Add-Check "frontend Excel import bundle" ([bool]$excelImportAsset) $excelImportAsset
} catch {
  Add-Check "frontend Excel import bundle" $false $_.Exception.Message
}

try {
  $aiProbe = @'
import json
import httpx

payload = {
    "question": "Jelaskan konsep variabel pemrograman secara singkat.",
    "course_context": "Smoke test otomatis Gurita LMS.",
}
response = httpx.post("http://127.0.0.1:8001/api/v1/ai/study-help", json=payload, timeout=90)
print(json.dumps({
    "status": response.status_code,
    "ok": response.status_code == 200 and bool(response.json().get("response")),
    "model": response.json().get("model", ""),
}))
'@
  $aiJson = $aiProbe | docker compose exec -T ai-service python -
  $ai = $aiJson | ConvertFrom-Json
  Add-Check "ai-service direct" ($ai.ok -eq $true) $ai.model
} catch {
  Add-Check "ai-service direct" $false $_.Exception.Message
}

$adminToken = Try-Login @(
  @{ Email = "admin@smkn1sragen.sch.id"; Password = "Admin@Gurita2026" },
  @{ Email = "admin@lms.local"; Password = "password" }
) "admin"

$teacherToken = Try-Login @(
  @{ Email = "guru@smkn1sragen.sch.id"; Password = "Guru@Gurita2026" },
  @{ Email = "budi.santoso@lms.local"; Password = "password" }
) "teacher"

try {
  $TemporaryStudent = New-TemporarySmokeStudent
  $studentToken = Try-Login @(
    @{ Email = $TemporaryStudent.Email; Password = $TemporaryStudent.Password },
    @{ Email = "siswa@smkn1sragen.sch.id"; Password = "Siswa@Gurita2026" },
    @{ Email = "andi.wijaya@lms.local"; Password = "password" }
  ) "student"
} catch {
  Add-Check "login:student" $false "temporary fixture failed: $($_.Exception.Message)"
  $studentToken = $null
}

if ($adminToken) {
  try {
    $users = Invoke-Json -Uri "$ApiV1/admin/users?per_page=2" -Headers (Auth-Headers $adminToken)
    Add-Check "admin users paginated" ($null -ne $users.meta -and $users.success)
  } catch {
    Add-Check "admin users paginated" $false $_.Exception.Message
  }

  try {
    $adminCourses = Invoke-Json -Uri "$ApiV1/admin/courses?per_page=100" -Headers (Auth-Headers $adminToken)
    $invalidProgress = @($adminCourses.data | Where-Object {
      [double]$_.average_progress -lt 0 -or [double]$_.average_progress -gt 100
    })
    $hasLessonContract = @($adminCourses.data | Where-Object {
      $_.PSObject.Properties.Name -contains "lessons_count"
    }).Count -eq @($adminCourses.data).Count
    Add-Check "admin course progress bounded" (
      $adminCourses.success -eq $true -and
      $invalidProgress.Count -eq 0 -and
      $hasLessonContract
    )
  } catch {
    Add-Check "admin course progress bounded" $false $_.Exception.Message
  }

  try {
    $securityLogs = Invoke-Json -Uri "$ApiV1/auditor/security-logs?per_page=100" -Headers (Auth-Headers $adminToken)
    $dashIdentifiers = @($securityLogs.data.data | Where-Object { $_.model_id -eq "-" })
    Add-Check "auditor context identifiers semantic" (
      $securityLogs.success -eq $true -and $dashIdentifiers.Count -eq 0
    )
  } catch {
    Add-Check "auditor context identifiers semantic" $false $_.Exception.Message
  }

  try {
    $idsSummary = Invoke-Json -Uri "$ApiV1/auditor/ids/summary" -Headers (Auth-Headers $adminToken)
    Add-Check "ids summary" ($idsSummary.success -eq $true -and $null -ne $idsSummary.data.open_alerts)
  } catch {
    Add-Check "ids summary" $false $_.Exception.Message
  }

  try {
    $idsAlerts = Invoke-Json -Uri "$ApiV1/auditor/ids/alerts?per_page=2&status=all" -Headers (Auth-Headers $adminToken)
    Add-Check "ids alerts" ($idsAlerts.success -eq $true -and $null -ne $idsAlerts.data.data)
  } catch {
    Add-Check "ids alerts" $false $_.Exception.Message
  }

  try {
    $idsAi = Invoke-Json -Uri "$ApiV1/auditor/ids/ai-insights" -Headers (Auth-Headers $adminToken)
    Add-Check "ids ai insights" ($idsAi.success -eq $true -and [bool]$idsAi.data.insight) $idsAi.data.mode
  } catch {
    Add-Check "ids ai insights" $false $_.Exception.Message
  }

  try {
    $siem = Invoke-Json -Method POST -Uri "$ApiV1/ai/chat" -Headers (Auth-Headers $adminToken) -Body @{
      message = "Apa itu SIEM dalam cyber security, bisa kamu jelaskan lengkap dan detail?"
    }
    $hasMarkdown = ($siem.data.message -match "\*\*") -or ($siem.data.message -match "1\.")
    Add-Check "ai siem markdown" ($siem.success -eq $true -and [bool]$siem.data.message -and $hasMarkdown) (First-Value @($siem.data.model, ""))
  } catch {
    Add-Check "ai siem markdown" $false $_.Exception.Message
  }
}

if ($teacherToken) {
  try {
    $courses = Invoke-Json -Uri "$ApiV1/teacher/courses" -Headers (Auth-Headers $teacherToken)
    Add-Check "teacher courses" ($courses.success -eq $true)
  } catch {
    Add-Check "teacher courses" $false $_.Exception.Message
  }

  try {
    $course = @($courses.data)[0]
    if (-not $course.id) {
      throw "Teacher has no course fixture for write-path smoke test"
    }
    $updatedCourse = Invoke-Json `
      -Method PUT `
      -Uri "$ApiV1/courses/$($course.id)" `
      -Headers (Auth-Headers $teacherToken) `
      -Body @{}
    Add-Check "teacher course write without mandatory 2fa" `
      ($updatedCourse.success -eq $true)
  } catch {
    Add-Check "teacher course write without mandatory 2fa" $false $_.Exception.Message
  }
}

if ($studentToken) {
  try {
    $enrollments = Invoke-Json -Uri "$ApiV1/my-enrollments" -Headers (Auth-Headers $studentToken)
    $hasCourseMetadata = @($enrollments.data | Where-Object {
      $_.course.PSObject.Properties.Name -contains "classroom_names"
    }).Count -eq @($enrollments.data).Count
    Add-Check "student my-enrollments" (
      $enrollments.success -eq $true -and $hasCourseMetadata
    )
  } catch {
    Add-Check "student my-enrollments" $false $_.Exception.Message
  }

  try {
    $myCourses = Invoke-Json -Uri "$ApiV1/my-courses" -Headers (Auth-Headers $studentToken)
    Add-Check "student my-courses compatibility" ($myCourses.success -eq $true)
  } catch {
    Add-Check "student my-courses compatibility" $false $_.Exception.Message
  }

  try {
    $chat = Invoke-Json -Method POST -Uri "$ApiV1/ai/chat" -Headers (Auth-Headers $studentToken) -Body @{
      message = "Tolong jelaskan inti materi pertama dengan bahasa sederhana."
    }
    Add-Check "backend ai chat" ($chat.success -eq $true -and [bool]$chat.data.message) (First-Value @($chat.data.model, ""))
  } catch {
    Add-Check "backend ai chat" $false $_.Exception.Message
  }
}

if ($adminToken) {
  try {
    $statuses = @()
    for ($i = 1; $i -le 6; $i++) {
      try {
        Invoke-WebRequest -Uri "$ApiV1/auth/login" -Method POST -ContentType "application/json" -Body '{"email":"smoke-rate-limit@example.test","password":"wrong-password"}' -UseBasicParsing -TimeoutSec 20 | Out-Null
        $statuses += 200
      } catch {
        $statuses += $_.Exception.Response.StatusCode.value__
      }
    }

    Start-Sleep -Seconds 1
    $rateLimitAlerts = Invoke-Json -Uri "$ApiV1/auditor/ids/alerts?status=all&search=rate_limit_exceeded&per_page=1" -Headers (Auth-Headers $adminToken)
    Add-Check "login 429 ids alert" ($statuses -contains 429 -and $rateLimitAlerts.success -eq $true -and $rateLimitAlerts.data.total -ge 1)
  } catch {
    Add-Check "login 429 ids alert" $false $_.Exception.Message
  }
}

foreach ($session in $TemporaryTwoFactorSessions) {
  try {
    # The preceding brute-force check intentionally consumes rate-limit state.
    # Clear only the development Redis database before cleanup so the temporary
    # 2FA accounts can always be restored to their seeded state.
    docker compose exec -T backend php artisan cache:clear | Out-Null
    $disableResult = Invoke-Json `
      -Method POST `
      -Uri "$ApiV1/profile/2fa/disable" `
      -Headers (Auth-Headers $session.Token) `
      -Body @{
        current_password = $session.Password
        otp = Get-Totp $session.Secret
      }
    Add-Check "cleanup temporary 2fa:$($session.Role)" ($disableResult.data.two_factor_enabled -eq $false)
  } catch {
    Add-Check "cleanup temporary 2fa:$($session.Role)" $false $_.Exception.Message
  }
}

if ($TemporaryStudent) {
  try {
    Add-Check "cleanup temporary student" `
      (Remove-TemporarySmokeStudent -StudentId $TemporaryStudent.Id)
  } catch {
    Add-Check "cleanup temporary student" $false $_.Exception.Message
  }
}

$failed = @($Checks | Where-Object { -not $_.Ok })
Write-Host ""
Write-Host "Smoke summary: $($Checks.Count - $failed.Count)/$($Checks.Count) passed"

if ($failed.Count -gt 0) {
  exit 1
}
