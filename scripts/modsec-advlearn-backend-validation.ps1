<#
.SYNOPSIS
    Validate Gurita backend IDS against the public ModSec-AdvLearn SQLi dataset.

.DESCRIPTION
    This is an external dataset validation harness. It sends legitimate, malicious,
    and adversarial SQLi payloads from the public ModSec-AdvLearn repository through
    the real Laravel backend and counts IDS alerts from backend storage only.

.OUTPUTS
    docs/evidence/external-validation/modsec-advlearn/modsec-advlearn-backend_*.json
    docs/evidence/external-validation/modsec-advlearn/modsec-advlearn-backend-details_*.csv
#>

param(
    [string]$ApiV1 = "http://localhost:8000/api/v1",
    [string]$DatasetDir = "external-datasets/modsec-advlearn/data/dataset",
    [string]$OutputDir = "docs/evidence/external-validation/modsec-advlearn",
    [int]$SamplesPerSet = 500,
    [string]$AdversarialFile = "adv_test_ms_pl4_rs20_100rounds.json",
    [int]$DelayMs = 2,
    [int]$IsolationResetEvery = 50,
    [ValidateSet("query_parameter", "profile_name_legacy")]
    [string]$ValidationContext = "query_parameter",
    [switch]$FullReset
)

$ErrorActionPreference = "Stop"

function Read-JsonArray {
    param([string]$Path)
    if (-not (Test-Path $Path)) { throw "Dataset file not found: $Path" }
    $items = Get-Content -Raw $Path | ConvertFrom-Json
    return @($items)
}

function Select-SampleRows {
    param([array]$Rows, [int]$Count)
    if ($Rows.Count -le $Count) { return $Rows }
    return $Rows | Select-Object -First $Count
}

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
        "admin" { @{ email = "admin@smkn1sragen.sch.id"; password = "Admin@Gurita2026" } }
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

function New-WilsonInterval {
    param([int]$Successes, [int]$Total)
    if ($Total -le 0) {
        return [pscustomobject]@{ successes = $Successes; total = $Total; rate_percent = 0; lower_percent = 0; upper_percent = 0; method = "wilson" }
    }

    $z = [double]1.959963984540054
    $n = [double]$Total
    $phat = [double]$Successes / $n
    $z2 = $z * $z
    $denom = 1.0 + ($z2 / $n)
    $center = ($phat + ($z2 / (2.0 * $n))) / $denom
    $margin = ($z * [math]::Sqrt((($phat * (1.0 - $phat)) / $n) + ($z2 / (4.0 * $n * $n)))) / $denom
    return [pscustomobject]@{
        successes = $Successes
        total = $Total
        rate_percent = [math]::Round($phat * 100, 2)
        lower_percent = [math]::Round([math]::Max(0.0, $center - $margin) * 100, 2)
        upper_percent = [math]::Round([math]::Min(1.0, $center + $margin) * 100, 2)
        method = "wilson"
    }
}

function Reset-RedisState {
    docker compose exec -T redis redis-cli FLUSHDB | Out-Null
}

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

if ($FullReset) {
    docker compose exec -T backend php artisan cache:clear | Out-Null
    docker compose exec -T redis redis-cli FLUSHDB | Out-Null
    docker compose exec -T backend php artisan research:reset-ids --force | Out-Null
}

$sets = @(
    @{ name = "legitimate_test"; file = "legitimate_test.json"; ground_truth = "normal"; expected_type = ""; label = "benign_http_parameters" },
    @{ name = "malicious_test"; file = "malicious_test.json"; ground_truth = "attack"; expected_type = "sql_injection_attempt"; label = "sqli" },
    @{ name = "adversarial_test"; file = $AdversarialFile; ground_truth = "attack"; expected_type = "sql_injection_attempt"; label = "adversarial_sqli" }
)

$studentToken = if ($ValidationContext -eq "profile_name_legacy") { Get-Token "student" } else { "" }
if ($ValidationContext -eq "profile_name_legacy") {
    $null = Get-Token "admin"
}
$details = New-Object System.Collections.Generic.List[object]
$summaries = New-Object System.Collections.Generic.List[object]
$startedAt = Get-Date

foreach ($set in $sets) {
    Reset-RedisState
    $path = Join-Path $DatasetDir $set.file
    $payloads = Select-SampleRows -Rows (Read-JsonArray -Path $path) -Count $SamplesPerSet
    $before = Get-IdsCounts
    $beforeExpected = if ($set.expected_type) { Get-TypeCount -Counts $before -Type $set.expected_type } else { [int]$before.total }
    $statusCounts = @{}

    Write-Host "[RUN] $($set.name): $($payloads.Count) samples" -ForegroundColor Cyan
    $index = 0
    foreach ($payload in $payloads) {
        if ($IsolationResetEvery -gt 0 -and $index -gt 0 -and $index % $IsolationResetEvery -eq 0) {
            Reset-RedisState
        }

        $payloadText = [string]$payload
        if ($ValidationContext -eq "query_parameter") {
            # ModSec-AdvLearn legitimate samples are captured HTTP query strings.
            # Preserve that context instead of coercing them into a person's name.
            $queryString = if ($set.ground_truth -eq "normal") {
                $payloadText.TrimStart("?")
            } else {
                "q=$payloadText"
            }
            $requestMethod = "GET"
            $requestPath = "/categories?$queryString"
            $requestBody = $null
            $requestToken = ""
        } else {
            $requestMethod = "PUT"
            $requestPath = "/profile"
            $requestBody = @{ name = $payloadText; phone = "081234567890" }
            $requestToken = $studentToken
        }

        $result = Invoke-Api `
            -Method $requestMethod `
            -Path $requestPath `
            -Token $requestToken `
            -Body $requestBody `
            -ExtraHeaders @{ "X-IDS-Evaluation" = "strict-backend-comparison" }

        $statusKey = [string]$result.Status
        if (-not $statusCounts.ContainsKey($statusKey)) { $statusCounts[$statusKey] = 0 }
        $statusCounts[$statusKey]++

        $details.Add([pscustomobject]@{
            dataset = "ModSec-AdvLearn"
            set_name = $set.name
            label = $set.label
            ground_truth = $set.ground_truth
            expected_alert_type = $set.expected_type
            validation_context = $ValidationContext
            request_method = $requestMethod
            request_path = $requestPath.Split("?")[0]
            payload_hash = (Get-FileHash -InputStream ([System.IO.MemoryStream]::new([System.Text.Encoding]::UTF8.GetBytes($payloadText))) -Algorithm SHA256).Hash.Substring(0,16)
            api_status = $result.Status
            client_error = $result.Error
        }) | Out-Null

        $index++
        if ($index % 100 -eq 0) { Write-Host "  $index/$($payloads.Count)" -ForegroundColor DarkGray }
        if ($DelayMs -gt 0) { Start-Sleep -Milliseconds $DelayMs }
    }

    Start-Sleep -Milliseconds 750
    $after = Get-IdsCounts
    $afterExpected = if ($set.expected_type) { Get-TypeCount -Counts $after -Type $set.expected_type } else { [int]$after.total }
    $alertOccurrences = [Math]::Max(0, $afterExpected - $beforeExpected)
    $alertOccurrences = [Math]::Min($alertOccurrences, $payloads.Count)
    $rate = [math]::Round(($alertOccurrences / [math]::Max($payloads.Count, 1)) * 100, 2)

    $summaries.Add([pscustomobject]@{
        set_name = $set.name
        label = $set.label
        ground_truth = $set.ground_truth
        samples = $payloads.Count
        expected_alert_type = $set.expected_type
        backend_alert_occurrences = $alertOccurrences
        rate_percent = $rate
        wilson_ci_95 = New-WilsonInterval -Successes $alertOccurrences -Total $payloads.Count
        status_counts = [pscustomobject]$statusCounts
    }) | Out-Null

    Write-Host "  -> alert occurrences: $alertOccurrences/$($payloads.Count) ($rate%)" -ForegroundColor Green
}

$attackSummaries = @($summaries | Where-Object { $_.ground_truth -eq "attack" })
$normalSummary = @($summaries | Where-Object { $_.ground_truth -eq "normal" } | Select-Object -First 1)
$attackTotal = ($attackSummaries | Measure-Object samples -Sum).Sum
$attackDetected = ($attackSummaries | Measure-Object backend_alert_occurrences -Sum).Sum
$normalTotal = if ($normalSummary) { [int]$normalSummary.samples } else { 0 }
$falsePositives = if ($normalSummary) { [int]$normalSummary.backend_alert_occurrences } else { 0 }

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$jsonPath = Join-Path $OutputDir "modsec-advlearn-backend_$timestamp.json"
$csvPath = Join-Path $OutputDir "modsec-advlearn-backend-details_$timestamp.csv"

$result = [ordered]@{
    generated_at = (Get-Date).ToString("s")
    script = "scripts/modsec-advlearn-backend-validation.ps1"
    dataset = [ordered]@{
        name = "ModSec-AdvLearn"
        repository = "https://github.com/pralab/modsec-advlearn"
        citation_doi = "10.1109/TIFS.2025.3583234"
        local_path = $DatasetDir
        adversarial_file = $AdversarialFile
    }
    validation_context = $ValidationContext
    methodology = if ($ValidationContext -eq "query_parameter") {
        "External ModSec-AdvLearn payloads are injected into the real Gurita Laravel backend as HTTP query parameters on /api/v1/categories. Legitimate captured query strings retain their original parameter context; attack payloads use the q parameter. Detection is counted from backend IDS alert occurrences only."
    } else {
        "Legacy diagnostic mode: external dataset payloads are injected into /api/v1/profile as the name field. This mode is retained only to reproduce the known context-mismatch result and must not be used as the primary external-validity claim."
    }
    total_attack_samples = [int]$attackTotal
    detected_attack_samples = [int]$attackDetected
    attack_detection_rate_percent = [math]::Round(($attackDetected / [math]::Max($attackTotal, 1)) * 100, 2)
    attack_detection_ci_95 = New-WilsonInterval -Successes $attackDetected -Total $attackTotal
    total_normal_samples = $normalTotal
    false_positives = $falsePositives
    false_positive_rate_percent = [math]::Round(($falsePositives / [math]::Max($normalTotal, 1)) * 100, 2)
    false_positive_ci_95 = New-WilsonInterval -Successes $falsePositives -Total $normalTotal
    elapsed_seconds = [math]::Round(((Get-Date) - $startedAt).TotalSeconds, 2)
    per_set = $summaries
    claim_boundary = @(
        "This is external dataset validation, not the primary deployed-system benchmark.",
        "Benign ModSec-AdvLearn samples are used for FPR because the dataset provides legitimate request parameters.",
        "The query-parameter context improves protocol alignment but does not recreate the original applications, routes, or business semantics from which the dataset was collected.",
        "Adversarial SQLi evaluates robustness against payload mutation, not all OWASP attack categories."
    )
}

$result | ConvertTo-Json -Depth 14 | Set-Content -Path $jsonPath -Encoding UTF8
$details | Export-Csv -NoTypeInformation -Path $csvPath -Encoding UTF8

Write-Host ""
Write-Host "=== ModSec-AdvLearn Backend Validation ===" -ForegroundColor Cyan
Write-Host "Attack detection: $($result.attack_detection_rate_percent)%"
Write-Host "False-positive rate: $($result.false_positive_rate_percent)%"
Write-Host "JSON: $jsonPath"
Write-Host "CSV:  $csvPath"
