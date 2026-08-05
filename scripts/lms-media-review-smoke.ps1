param(
  [switch]$ClearCache
)

$ErrorActionPreference = "Stop"

$ApiBase = "http://localhost:8000/api"
$ApiV1 = "$ApiBase/v1"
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

function Auth-Headers {
  param([string]$Token)
  @{ Authorization = "Bearer $Token" }
}

function Login {
  param([string]$Email, [string]$Password)
  $result = Invoke-Json -Method POST -Uri "$ApiV1/auth/login" -Body @{
    email = $Email
    password = $Password
  }
  return $result.data.token
}

if ($ClearCache) {
  docker compose exec -T backend php artisan cache:clear | Out-Null
  Add-Check "laravel cache clear" $true
}

$teacherToken = $null
try {
  $teacherToken = Login "guru@smkn1sragen.sch.id" "Guru@Gurita2026"
  Add-Check "login:teacher" ([bool]$teacherToken)
} catch {
  Add-Check "login:teacher" $false $_.Exception.Message
}

if ($teacherToken) {
  try {
    $courses = Invoke-Json -Uri "$ApiV1/my-courses" -Headers (Auth-Headers $teacherToken)
    $courseList = @($courses.data)
    if ($courses.data.data) {
      $courseList = @($courses.data.data)
    }

    $courseWithThumb = $courseList | Where-Object { $_.thumbnail } | Select-Object -First 1
    if ($courseWithThumb) {
      $apiOrigin = $ApiV1 -replace "/api/v1$", ""
      $thumbnail = "$($courseWithThumb.thumbnail)"
      if ($thumbnail -notmatch "^https?://") {
        $thumbnail = "$apiOrigin/storage/" + (($thumbnail -replace "^/+", "") -replace "^storage/", "")
      }
      $thumbRes = Invoke-WebRequest -Uri $thumbnail -UseBasicParsing -TimeoutSec 30
      Add-Check "course thumbnail http 200" ($thumbRes.StatusCode -eq 200) $thumbnail
    } else {
      Add-Check "course thumbnail http 200" $true "no thumbnail course to verify"
    }
  } catch {
    Add-Check "course thumbnail http 200" $false $_.Exception.Message
  }

  try {
    $overview = Invoke-Json -Uri "$ApiV1/teacher/review-overview" -Headers (Auth-Headers $teacherToken)
    $rows = @(
      $overview.data.overview.modules |
        ForEach-Object { $_.lessons } |
        ForEach-Object { $_.review_items } |
        Where-Object { $_.kind -eq "assignment" } |
        ForEach-Object { $_.student_statuses } |
        Where-Object { $_.submission_id }
    )
    Add-Check "review overview assignment rows" ($rows.Count -ge 1) "$($rows.Count) submitted rows"

    $rowWithFile = $rows | Where-Object { $_.files -and $_.files.Count -gt 0 } | Select-Object -First 1
    Add-Check "review overview exposes files" ([bool]$rowWithFile)

    if ($rowWithFile) {
      $file = @($rowWithFile.files)[0]
      $encodedPath = [uri]::EscapeDataString("$($file.path)")
      $fileRes = Invoke-WebRequest `
        -Uri "$ApiV1/materials/view?path=$encodedPath" `
        -Headers (Auth-Headers $teacherToken) `
        -UseBasicParsing `
        -TimeoutSec 30
      Add-Check "teacher can open submission file" ($fileRes.StatusCode -eq 200) "$($file.name)"
    }
  } catch {
    Add-Check "review overview submission files" $false $_.Exception.Message
  }
}

$passed = ($Checks | Where-Object { $_.Ok }).Count
$total = $Checks.Count
Write-Host ""
Write-Host "Media/review smoke summary: $passed/$total passed"

if ($passed -ne $total) {
  exit 1
}
