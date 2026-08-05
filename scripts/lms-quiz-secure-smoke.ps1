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

function Auth-Headers {
  param([string]$Token)
  @{ Authorization = "Bearer $Token" }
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
    $params.Body = ($Body | ConvertTo-Json -Depth 12)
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

function As-Array {
  param($Value)

  if ($null -eq $Value) {
    return @()
  }

  if ($Value -is [array]) {
    return @($Value)
  }

  return @($Value)
}

function Get-Response-Items {
  param($Response)

  $data = $Response.data
  if ($null -eq $data) {
    return @()
  }

  if ($data.PSObject.Properties.Name -contains "data") {
    return As-Array $data.data
  }

  if ($data.PSObject.Properties.Name -contains "enrollments") {
    return As-Array $data.enrollments
  }

  return As-Array $data
}

function Find-Quiz-Lesson {
  param(
    [array]$Enrollments,
    [string]$Token
  )

  foreach ($enrollment in $Enrollments) {
    $course = $enrollment.course
    $courseId = First-Value @($enrollment.course_id, $course.id, $enrollment.id)
    if (-not $courseId) {
      continue
    }

    try {
      $courseResponse = Invoke-Json -Uri "$ApiV1/courses/$courseId" -Headers (Auth-Headers $Token)
      $courseData = $courseResponse.data
      $modules = As-Array $courseData.modules

      foreach ($module in $modules) {
        foreach ($lesson in (As-Array $module.lessons)) {
          $lessonType = First-Value @($lesson.type, $lesson.content_type)
          if ($lessonType -eq "quiz") {
            return [pscustomobject]@{
              CourseId = $courseData.id
              LessonId = $lesson.id
              LessonTitle = $lesson.title
            }
          }
        }
      }
    } catch {
      continue
    }
  }

  return $null
}

function Test-Http-Status {
  param(
    [string]$Name,
    [string]$Method,
    [string]$Uri,
    [hashtable]$Headers,
    $Body,
    [int[]]$Expected
  )

  try {
    $params = @{
      Method = $Method
      Uri = $Uri
      Headers = $Headers
      UseBasicParsing = $true
      TimeoutSec = 45
    }

    if ($null -ne $Body) {
      $params.ContentType = "application/json"
      $params.Body = ($Body | ConvertTo-Json -Depth 12)
    }

    Invoke-WebRequest @params | Out-Null
    Add-Check $Name ($Expected -contains 200) "HTTP 200"
  } catch {
    $status = $null
    if ($_.Exception.Response) {
      $status = $_.Exception.Response.StatusCode.value__
    }
    Add-Check $Name ($Expected -contains $status) "HTTP $status"
  }
}

if ($ClearCache) {
  docker compose exec -T backend php artisan cache:clear | Out-Null
  Add-Check "laravel cache clear" $true
}

$teacherToken = Try-Login @(
  @{ Email = "guru@smkn1sragen.sch.id"; Password = "Guru@Gurita2026" },
  @{ Email = "budi.santoso@lms.local"; Password = "password" }
) "teacher"

$studentToken = Try-Login @(
  @{ Email = "siswa@smkn1sragen.sch.id"; Password = "Siswa@Gurita2026" },
  @{ Email = "andi.wijaya@lms.local"; Password = "password" }
) "student"

$tempCourseId = $null
$tempEnrollmentId = $null

if ($teacherToken -and $studentToken) {
  try {
    $stamp = Get-Date -Format "yyyyMMddHHmmss"
    $course = Invoke-Json -Method POST -Uri "$ApiV1/courses" -Headers (Auth-Headers $teacherToken) -Body @{
      title = "Quiz Secure Smoke $stamp"
      description = "Temporary course for quiz secure-by-design smoke."
      short_description = "Temporary quiz security fixture."
      duration_hours = 1
    }
    $tempCourseId = $course.data.id
    Add-Check "temporary draft course created" ([bool]$tempCourseId) "$tempCourseId"

    $module = Invoke-Json -Method POST -Uri "$ApiV1/courses/$tempCourseId/modules" -Headers (Auth-Headers $teacherToken) -Body @{
      title = "Published Module"
      description = "Temporary module"
      order = 1
      is_published = $true
    }
    $moduleId = $module.data.id
    Add-Check "temporary module created" ([bool]$moduleId) "$moduleId"

    $lesson = Invoke-Json -Method POST -Uri "$ApiV1/modules/$moduleId/lessons" -Headers (Auth-Headers $teacherToken) -Body @{
      title = "Server-Tracked Quiz"
      description = "Temporary quiz lesson"
      type = "quiz"
      content = "Open this quiz through the official quiz route."
      duration_minutes = 5
      order = 1
      is_published = $true
      resources = @{
        quiz_settings = @{
          max_attempts = 1
        }
        quiz_questions = @(
          @{
            question = "HTTP is stateless."
            type = "true_false"
            correct_answer = "A"
            points = 1
          },
          @{
            question = "Explain why authentication protects LMS quiz integrity."
            type = "essay"
            points = 2
          }
        )
      }
    }
    $lessonId = $lesson.data.id
    Add-Check "temporary quiz lesson created" ([bool]$lessonId) "$lessonId"

    $enrollment = Invoke-Json -Method POST -Uri "$ApiV1/courses/$tempCourseId/enrollments" -Headers (Auth-Headers $teacherToken) -Body @{
      student_email = "siswa@smkn1sragen.sch.id"
    }
    $tempEnrollmentId = $enrollment.data.id
    Add-Check "temporary student enrollment created" ([bool]$tempEnrollmentId) "$tempEnrollmentId"

    Test-Http-Status `
      -Name "draft course quiz bootstrap rejected" `
      -Method "GET" `
      -Uri "$ApiV1/lessons/$lessonId/quiz/bootstrap" `
      -Headers (Auth-Headers $studentToken) `
      -Body $null `
      -Expected @(403)

    $publishedCourse = Invoke-Json -Method PUT -Uri "$ApiV1/courses/$tempCourseId" -Headers (Auth-Headers $teacherToken) -Body @{
      status = "published"
    }
    Add-Check "temporary course published" ($publishedCourse.success -eq $true)

    $bootstrap = Invoke-Json -Uri "$ApiV1/lessons/$lessonId/quiz/bootstrap" -Headers (Auth-Headers $studentToken)
      $quizId = $bootstrap.data.quiz_id
      Add-Check "official quiz bootstrap" ([bool]$quizId) "$quizId"

      if ($quizId) {
        Test-Http-Status `
          -Name "empty quiz submit rejected" `
          -Method "POST" `
          -Uri "$ApiV1/quizzes/$quizId/submit" `
          -Headers (Auth-Headers $studentToken) `
          -Body @{ answers = @{} } `
          -Expected @(422)
      }
  } catch {
    Add-Check "quiz secure smoke execution" $false $_.Exception.Message
  } finally {
    if ($tempEnrollmentId -and $tempCourseId -and $teacherToken) {
      try {
        Invoke-Json -Method DELETE -Uri "$ApiV1/courses/$tempCourseId/enrollments/$tempEnrollmentId" -Headers (Auth-Headers $teacherToken) | Out-Null
        Add-Check "temporary enrollment cleanup" $true "$tempEnrollmentId"
      } catch {
        Add-Check "temporary enrollment cleanup" $false $_.Exception.Message
      }
    }

    if ($tempCourseId -and $teacherToken) {
      try {
        Invoke-Json -Method DELETE -Uri "$ApiV1/courses/$tempCourseId" -Headers (Auth-Headers $teacherToken) | Out-Null
        Add-Check "temporary course cleanup" $true "$tempCourseId"
      } catch {
        Add-Check "temporary course cleanup" $false $_.Exception.Message
      }
    }
  }
}

$failed = @($Checks | Where-Object { -not $_.Ok })
Write-Host ""
Write-Host "Quiz secure smoke summary: $($Checks.Count - $failed.Count)/$($Checks.Count) passed"

New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$jsonPath = Join-Path $OutputDir "quiz-secure-smoke_$timestamp.json"
$checkRows = foreach ($check in $Checks) {
  [pscustomobject]@{
    name = $check.Name
    ok = $check.Ok
    detail = $check.Detail
  }
}

@{
  generated_at = (Get-Date).ToString("o")
  total = $Checks.Count
  passed = $Checks.Count - $failed.Count
  failed = $failed.Count
  checks = @($checkRows)
} | ConvertTo-Json -Depth 8 | Set-Content -Encoding UTF8 -Path $jsonPath

Write-Host "Evidence: $jsonPath"

if ($failed.Count -gt 0) {
  exit 1
}
