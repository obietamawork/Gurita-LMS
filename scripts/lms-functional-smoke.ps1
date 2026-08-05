param(
  [switch]$ClearCache
)

$ErrorActionPreference = "Stop"

$ApiBase = "http://localhost:8000/api"
$ApiV1 = "$ApiBase/v1"
$OutputDir = "docs/evidence/functional-lms-smoke"
$Checks = New-Object System.Collections.Generic.List[object]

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
    TimeoutSec = 45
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

function Auth-Headers {
  param([string]$Token)
  @{ Authorization = "Bearer $Token" }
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

      $token = First-Value @($result.data.token, $result.data.access_token, $result.token, $result.access_token)
      if ($token) {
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

function Test-Get {
  param(
    [string]$Name,
    [string]$Path,
    [string]$Token,
    [scriptblock]$Assert = { param($Response) $Response.success -eq $true }
  )

  try {
    $response = Invoke-Json -Uri "$ApiV1$Path" -Headers (Auth-Headers $Token)
    $ok = & $Assert $response
    Add-Check $Name ([bool]$ok)
  } catch {
    Add-Check $Name $false $_.Exception.Message
  }
}

function Test-PublicGet {
  param(
    [string]$Name,
    [string]$Path,
    [scriptblock]$Assert = { param($Response) $Response.success -eq $true }
  )

  try {
    $response = Invoke-Json -Uri "$ApiV1$Path"
    $ok = & $Assert $response
    Add-Check $Name ([bool]$ok)
  } catch {
    Add-Check $Name $false $_.Exception.Message
  }
}

function Test-Unauthenticated {
  param(
    [string]$Name,
    [string]$Path
  )

  try {
    Invoke-WebRequest -Uri "$ApiV1$Path" -UseBasicParsing -TimeoutSec 30 | Out-Null
    Add-Check $Name $false "request unexpectedly succeeded"
  } catch {
    $status = $null
    if ($_.Exception.Response) {
      $status = $_.Exception.Response.StatusCode.value__
    }
    Add-Check $Name ($status -eq 401) "HTTP $status"
  }
}

function Test-Forbidden {
  param(
    [string]$Name,
    [string]$Path,
    [string]$Token
  )

  try {
    Invoke-WebRequest -Uri "$ApiV1$Path" -Headers (Auth-Headers $Token) -UseBasicParsing -TimeoutSec 30 | Out-Null
    Add-Check $Name $false "request unexpectedly succeeded"
  } catch {
    $status = $null
    if ($_.Exception.Response) {
      $status = $_.Exception.Response.StatusCode.value__
    }
    Add-Check $Name ($status -eq 403) "HTTP $status"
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

Test-Unauthenticated "public cannot browse courses" "/courses"
Test-PublicGet "public categories" "/categories"

$adminToken = Try-Login @(
  @{ Email = "admin@smkn1sragen.sch.id"; Password = "Admin@Gurita2026" },
  @{ Email = "admin@lms.local"; Password = "password" }
) "admin"

$teacherToken = Try-Login @(
  @{ Email = "guru@smkn1sragen.sch.id"; Password = "Guru@Gurita2026" },
  @{ Email = "budi.santoso@lms.local"; Password = "password" }
) "teacher"

$studentToken = Try-Login @(
  @{ Email = "siswa@smkn1sragen.sch.id"; Password = "Siswa@Gurita2026" },
  @{ Email = "andi.wijaya@lms.local"; Password = "password" }
) "student"

$auditorToken = Try-Login @(
  @{ Email = "auditor@smkn1sragen.sch.id"; Password = "Auditor@Gurita2026" },
  @{ Email = "auditor@lms.local"; Password = "password" }
) "auditor"

$realAuditorToken = $auditorToken
if (-not $auditorToken -and $adminToken) {
  $auditorToken = $adminToken
  Add-Check "auditor fallback token" $true "admin role can access auditor routes"
}

if ($adminToken) {
  Test-Get "auth me:admin" "/auth/me" $adminToken
  Test-Get "profile show:admin" "/profile" $adminToken
  Test-Get "admin dashboard stats" "/admin/dashboard-stats" $adminToken
  Test-Get "admin users" "/admin/users?per_page=5" $adminToken
  Test-Get "admin courses" "/admin/courses" $adminToken
  Test-Get "admin class stats" "/admin/classes/stats" $adminToken
  Test-Get "admin departments" "/admin/departments" $adminToken
  Test-Get "admin grade levels" "/admin/grade-levels" $adminToken
  Test-Get "admin academic years" "/admin/academic-years" $adminToken
  Test-Get "admin classrooms" "/admin/classrooms" $adminToken
  Test-Get "admin audit logs" "/admin/audit-logs?per_page=5" $adminToken
  Test-Get "admin ai logs" "/admin/ai-logs" $adminToken
}

if ($teacherToken) {
  Test-Get "auth me:teacher" "/auth/me" $teacherToken
  Test-Get "teacher stats" "/teacher/stats" $teacherToken
  Test-Get "teacher courses" "/teacher/courses" $teacherToken
  Test-Get "teacher activities" "/teacher/activities" $teacherToken
  Test-Get "teacher submissions" "/teacher/submissions" $teacherToken
  Test-Get "teacher review overview" "/teacher/review-overview" $teacherToken { param($Response) $Response.success -eq $true -and $null -ne $Response.data.overview }
  Test-Get "teacher pending quiz attempts" "/teacher/quiz-attempts/pending?per_page=5" $teacherToken
  Test-Get "teacher departments" "/teacher/departments" $teacherToken
  Test-Get "teacher grade levels" "/teacher/grade-levels" $teacherToken
  Test-Get "teacher classrooms" "/teacher/classrooms" $teacherToken
  Test-Get "teacher academic years" "/teacher/academic-years" $teacherToken
  Test-Get "teacher my courses compatibility" "/my-courses" $teacherToken
}

if ($studentToken) {
  Test-Get "auth me:student" "/auth/me" $studentToken
  Test-Get "student my enrollments" "/my-enrollments" $studentToken
  Test-Get "student my courses compatibility" "/my-courses" $studentToken
  Test-Forbidden "rbac student cannot list admin users" "/admin/users?per_page=1" $studentToken
}

if ($teacherToken) {
  Test-Forbidden "rbac teacher cannot access auditor ids" "/auditor/ids/summary" $teacherToken
}

if ($realAuditorToken) {
  Test-Forbidden "rbac auditor cannot browse courses" "/courses" $realAuditorToken
  Test-Forbidden "rbac auditor cannot use my-courses" "/my-courses" $realAuditorToken
  Test-Forbidden "rbac auditor cannot access teacher review" "/teacher/review-overview" $realAuditorToken
  Test-Forbidden "rbac auditor cannot list admin users" "/admin/users?per_page=1" $realAuditorToken
  Test-Forbidden "rbac auditor cannot list student enrollments" "/my-enrollments" $realAuditorToken
} else {
  Add-Check "rbac auditor isolation skipped" $true "no real auditor token; fallback admin used only for auditor route availability"
}

if ($auditorToken) {
  Test-Get "auditor ids summary" "/auditor/ids/summary" $auditorToken
  Test-Get "auditor ids metrics" "/auditor/ids/metrics" $auditorToken
  Test-Get "auditor ids alerts" "/auditor/ids/alerts?status=all&per_page=5" $auditorToken
  Test-Get "auditor ids ai insights" "/auditor/ids/ai-insights" $auditorToken { param($Response) $Response.success -eq $true -and [bool]$Response.data.insight }
  Test-Get "auditor ids action logs" "/auditor/ids/action-logs?per_page=5" $auditorToken
  Test-Get "auditor security logs" "/auditor/security-logs?per_page=5" $auditorToken
  Test-Get "auditor active sessions" "/auditor/active-sessions" $auditorToken
  Test-Get "auditor blocked ips" "/auditor/blocked-ips" $auditorToken
}

$failed = @($Checks | Where-Object { -not $_.Ok })
Write-Host ""
Write-Host "Functional LMS smoke summary: $($Checks.Count - $failed.Count)/$($Checks.Count) passed"

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$csvPath = Join-Path $OutputDir "functional-lms-smoke_$timestamp.csv"
$jsonPath = Join-Path $OutputDir "functional-lms-smoke_$timestamp.json"
$passedCount = $Checks.Count - $failed.Count
$passRate = 0
if ($Checks.Count -gt 0) {
  $passRate = [double](("{0:F2}" -f (([double]$passedCount / [double]$Checks.Count) * 100)))
}
$checkRows = foreach ($check in $Checks) {
  [pscustomobject]@{
    name = $check.Name
    ok = $check.Ok
    detail = $check.Detail
  }
}

$Checks | Export-Csv -NoTypeInformation -Encoding UTF8 -Path $csvPath
@{
  generated_at = (Get-Date).ToString("o")
  total = $Checks.Count
  passed = $passedCount
  failed = $failed.Count
  pass_rate = $passRate
  checks = @($checkRows)
} | ConvertTo-Json -Depth 8 | Set-Content -Encoding UTF8 -Path $jsonPath

Write-Host "Evidence exported:"
Write-Host "  CSV:  $csvPath"
Write-Host "  JSON: $jsonPath"

if ($failed.Count -gt 0) {
  exit 1
}
