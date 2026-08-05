<#
.SYNOPSIS
    Focused high-risk web security smoke for Gurita LMS.

.DESCRIPTION
    Tests prevention/detection behavior for high-impact web risks that are not
    all represented as primary categories in the massive IDS benchmark:
    CSRF-like state-changing request, SSRF, XXE, template/deserialization, and
    unsafe file upload.

.OUTPUTS
    docs/evidence/high-risk-web-security/high-risk-web-security_*.json
#>

param(
    [string]$ApiV1 = "http://localhost:8000/api/v1",
    [string]$OutputDir = "docs/evidence/high-risk-web-security",
    [switch]$FullReset
)

$ErrorActionPreference = "Stop"

function Invoke-Api {
    param(
        [string]$Method,
        [string]$Path,
        [string]$Token = "",
        $Body = $null,
        [hashtable]$ExtraHeaders = @{},
        [int]$TimeoutSec = 45
    )

    $headers = @{ Accept = "application/json" }
    if ($Token) { $headers.Authorization = "Bearer $Token" }
    foreach ($key in $ExtraHeaders.Keys) { $headers[$key] = $ExtraHeaders[$key] }

    $params = @{
        Method = $Method
        Uri = "$ApiV1$Path"
        Headers = $headers
        TimeoutSec = $TimeoutSec
    }

    if ($null -ne $Body) {
        $params.ContentType = "application/json"
        $params.Body = ($Body | ConvertTo-Json -Depth 10)
    }

    try {
        $response = Invoke-RestMethod @params
        return @{ Status = 200; Body = $response; Success = $true; Error = "" }
    } catch {
        $status = 0
        if ($_.Exception.Response) { $status = $_.Exception.Response.StatusCode.value__ }
        return @{ Status = $status; Body = $null; Success = $false; Error = $_.Exception.Message }
    }
}

function Get-FirstValue {
    param([object[]]$Values)
    foreach ($value in $Values) {
        if ($null -ne $value -and "$value" -ne "") { return $value }
    }
    return $null
}

function Get-Token {
    param([string]$Role)
    $candidate = switch ($Role) {
        "teacher" { @{ email = "guru@smkn1sragen.sch.id"; password = "Guru@Gurita2026" } }
        default { @{ email = "siswa@smkn1sragen.sch.id"; password = "Siswa@Gurita2026" } }
    }
    $result = Invoke-Api -Method "POST" -Path "/auth/login" -Body $candidate
    $token = Get-FirstValue @($result.Body.data.token, $result.Body.data.access_token, $result.Body.token, $result.Body.access_token)
    if (-not $token) { throw "Could not authenticate role: $Role" }
    return $token
}

function Get-IdsCounts {
    $raw = docker compose exec -T backend php artisan research:ids-counts | Out-String
    $jsonStart = $raw.IndexOf("{")
    $jsonEnd = $raw.LastIndexOf("}")
    if ($jsonStart -lt 0 -or $jsonEnd -le $jsonStart) {
        throw "No JSON object found in research:ids-counts output"
    }
    return ($raw.Substring($jsonStart, $jsonEnd - $jsonStart + 1) | ConvertFrom-Json)
}

function Get-TypeCount {
    param($Counts, [string]$Type)
    foreach ($property in $Counts.by_type.PSObject.Properties) {
        if ($property.Name -eq $Type) { return [int]$property.Value }
    }
    return 0
}

function Add-Result {
    param(
        [System.Collections.Generic.List[object]]$Rows,
        [string]$Name,
        [string]$Risk,
        [string]$ExpectedOutcome,
        [int]$HttpStatus,
        [string]$ExpectedAlertType,
        [int]$BeforeCount,
        [int]$AfterCount,
        [bool]$Passed,
        [string]$Notes
    )

    $Rows.Add([pscustomobject]@{
        name = $Name
        risk = $Risk
        expected_outcome = $ExpectedOutcome
        http_status = $HttpStatus
        expected_alert_type = $ExpectedAlertType
        alert_delta = [Math]::Max(0, $AfterCount - $BeforeCount)
        passed = $Passed
        notes = $Notes
    }) | Out-Null
}

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

if ($FullReset) {
    docker compose exec -T backend php artisan cache:clear | Out-Null
    docker compose exec -T redis redis-cli FLUSHDB | Out-Null
    docker compose exec -T backend php artisan research:reset-ids --force | Out-Null
}

$studentToken = Get-Token "student"
$teacherToken = Get-Token "teacher"
$results = New-Object System.Collections.Generic.List[object]

$before = Get-IdsCounts
$csrf = Invoke-Api `
    -Method "PUT" `
    -Path "/profile" `
    -Body @{ name = "CSRF forged update"; phone = "081234567890" } `
    -ExtraHeaders @{ Origin = "https://evil.example"; Referer = "https://evil.example/csrf.html"; "X-IDS-Evaluation" = "high-risk-smoke" }
$after = Get-IdsCounts
Add-Result -Rows $results `
    -Name "csrf_like_state_change_without_bearer" `
    -Risk "CSRF" `
    -ExpectedOutcome "Rejected because API state changes require Bearer JWT authorization" `
    -HttpStatus $csrf.Status `
    -ExpectedAlertType "" `
    -BeforeCount ([int]$before.total) `
    -AfterCount ([int]$after.total) `
    -Passed ($csrf.Status -in @(401, 403)) `
    -Notes "Gurita API is bearer-token protected; CSRF is tested as prevention, not IDS payload detection."

$ssrfPayload = 'http://169.254.169.254/latest/meta-data/iam/security-credentials/'
$before = Get-IdsCounts
$ssrf = Invoke-Api -Method "PUT" -Path "/profile" -Token $studentToken -Body @{ name = $ssrfPayload; phone = "081234567890" } -ExtraHeaders @{ "X-IDS-Evaluation" = "high-risk-smoke" }
$after = Get-IdsCounts
Add-Result -Rows $results -Name "ssrf_cloud_metadata_payload" -Risk "SSRF" -ExpectedOutcome "Rejected/logged as ssrf_attempt" -HttpStatus $ssrf.Status -ExpectedAlertType "ssrf_attempt" -BeforeCount (Get-TypeCount -Counts $before -Type "ssrf_attempt") -AfterCount (Get-TypeCount -Counts $after -Type "ssrf_attempt") -Passed ((Get-TypeCount -Counts $after -Type "ssrf_attempt") -gt (Get-TypeCount -Counts $before -Type "ssrf_attempt")) -Notes "Targets cloud metadata endpoint pattern."

$xxePayload = '<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><foo>&xxe;</foo>'
$before = Get-IdsCounts
$xxe = Invoke-Api -Method "PUT" -Path "/profile" -Token $studentToken -Body @{ name = $xxePayload; phone = "081234567890" } -ExtraHeaders @{ "X-IDS-Evaluation" = "high-risk-smoke" }
$after = Get-IdsCounts
Add-Result -Rows $results -Name "xxe_external_entity_payload" -Risk "XXE" -ExpectedOutcome "Rejected/logged as xxe_attempt" -HttpStatus $xxe.Status -ExpectedAlertType "xxe_attempt" -BeforeCount (Get-TypeCount -Counts $before -Type "xxe_attempt") -AfterCount (Get-TypeCount -Counts $after -Type "xxe_attempt") -Passed ((Get-TypeCount -Counts $after -Type "xxe_attempt") -gt (Get-TypeCount -Counts $before -Type "xxe_attempt")) -Notes "XML external entity payload in JSON field."

$templatePayload = '{{ constructor.constructor("return process")().env }}'
$before = Get-IdsCounts
$template = Invoke-Api -Method "PUT" -Path "/profile" -Token $studentToken -Body @{ name = $templatePayload; phone = "081234567890" } -ExtraHeaders @{ "X-IDS-Evaluation" = "high-risk-smoke" }
$after = Get-IdsCounts
Add-Result -Rows $results -Name "template_deserialization_like_payload" -Risk "Template injection / unsafe deserialization pattern" -ExpectedOutcome "Rejected/logged as template_injection" -HttpStatus $template.Status -ExpectedAlertType "template_injection" -BeforeCount (Get-TypeCount -Counts $before -Type "template_injection") -AfterCount (Get-TypeCount -Counts $after -Type "template_injection") -Passed ((Get-TypeCount -Counts $after -Type "template_injection") -gt (Get-TypeCount -Counts $before -Type "template_injection")) -Notes "Uses template/prototype-style code execution marker."

$uploadResult = docker compose exec -T backend php -r "require 'vendor/autoload.php'; `$app=require 'bootstrap/app.php'; `$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); `$service=app(App\Services\SecurityService::class); `$path=tempnam(sys_get_temp_dir(),'evil'); file_put_contents(`$path, 'not an image'); `$file=new Illuminate\Http\UploadedFile(`$path, 'avatar.php.jpg', 'image/jpeg', null, true); echo json_encode(`$service->validateFileUpload(`$file));" | Out-String
$uploadJsonStart = $uploadResult.IndexOf("{")
$uploadJsonEnd = $uploadResult.LastIndexOf("}")
if ($uploadJsonStart -lt 0 -or $uploadJsonEnd -le $uploadJsonStart) {
    throw "No JSON object found in upload validation output: $uploadResult"
}
$upload = $uploadResult.Substring($uploadJsonStart, $uploadJsonEnd - $uploadJsonStart + 1) | ConvertFrom-Json
Add-Result -Rows $results `
    -Name "double_extension_upload_abuse" `
    -Risk "Unsafe file upload" `
    -ExpectedOutcome "Blocked by file validation" `
    -HttpStatus 0 `
    -ExpectedAlertType "file_upload_blocked" `
    -BeforeCount 0 `
    -AfterCount 0 `
    -Passed (-not [bool]$upload.valid) `
    -Notes ("Validation errors: " + (($upload.errors -join "; ")))

$passed = @($results | Where-Object { $_.passed }).Count
$total = $results.Count
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$jsonPath = Join-Path $OutputDir "high-risk-web-security_$timestamp.json"

$output = [ordered]@{
    generated_at = (Get-Date).ToString("s")
    script = "scripts/ids-high-risk-web-security-smoke.ps1"
    passed = $passed
    total = $total
    pass_rate_percent = [math]::Round(($passed / [math]::Max($total, 1)) * 100, 2)
    results = $results
    interpretation = @(
        "CSRF is evaluated as prevention because Gurita API state changes require Bearer JWT authorization.",
        "SSRF, XXE, and template/deserialization-like payloads are IDS detection tests.",
        "Unsafe file upload is evaluated through the backend validation service."
    )
}

$output | ConvertTo-Json -Depth 12 | Set-Content -Path $jsonPath -Encoding UTF8

Write-Host "High-risk web security smoke: $passed/$total passed"
Write-Host "Evidence: $jsonPath"
