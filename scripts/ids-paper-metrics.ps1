<#
.SYNOPSIS
    Generate paper-oriented IDS metrics from backend evidence.

.DESCRIPTION
    Computes Wilson 95% confidence intervals for detection rate and false
    positive rate, then optionally collects alert deduplication storage metrics
    from the Laravel backend database through the research:ids-counts command.

.OUTPUTS
    docs/evidence/paper-metrics/ids-paper-metrics_*.json
#>

param(
    [string]$EvidencePath = "",
    [string]$OutputDir = "docs/evidence/paper-metrics",
    [switch]$SkipStorageSnapshot
)

$ErrorActionPreference = "Stop"

if (-not $EvidencePath) {
    $latest = Get-ChildItem -Path "docs/evidence/backend-massive-comparison" -Filter "backend-massive-results_*.json" |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1

    if (-not $latest) {
        throw "No backend massive evidence JSON found."
    }

    $EvidencePath = $latest.FullName
}

if (-not (Test-Path $EvidencePath)) {
    throw "Evidence file not found: $EvidencePath"
}

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

function Get-WilsonInterval {
    param(
        [int]$Successes,
        [int]$Total,
        [double]$Z = 1.959963984540054
    )

    if ($Total -le 0) {
        return [pscustomobject]@{
            successes = $Successes
            total = $Total
            rate = 0
            lower = 0
            upper = 0
            confidence_level = 0.95
            method = "wilson"
        }
    }

    $n = [double]$Total
    $phat = [double]$Successes / $n
    $z2 = $Z * $Z
    $denominator = 1 + ($z2 / $n)
    $center = ($phat + ($z2 / (2 * $n))) / $denominator
    $margin = ($Z * [math]::Sqrt((($phat * (1 - $phat)) / $n) + ($z2 / (4 * $n * $n)))) / $denominator

    $lower = [math]::Max(0.0, $center - $margin)
    $upper = [math]::Min(1.0, $center + $margin)

    return [pscustomobject]@{
        successes = $Successes
        total = $Total
        rate = [math]::Round($phat, 6)
        lower = [math]::Round($lower, 6)
        upper = [math]::Round($upper, 6)
        rate_percent = [math]::Round($phat * 100, 2)
        lower_percent = [math]::Round($lower * 100, 2)
        upper_percent = [math]::Round($upper * 100, 2)
        confidence_level = 0.95
        method = "wilson"
    }
}

function Convert-PropertiesToHashtable {
    param([object]$InputObject)

    $result = [ordered]@{}
    if ($null -eq $InputObject) {
        return $result
    }

    foreach ($property in $InputObject.PSObject.Properties) {
        $result[$property.Name] = $property.Value
    }

    return $result
}

function Get-StorageSnapshot {
    try {
        $raw = docker compose exec -T backend php artisan research:ids-counts | Out-String
        $jsonStart = $raw.IndexOf("{")
        $jsonEnd = $raw.LastIndexOf("}")
        if ($jsonStart -lt 0 -or $jsonEnd -le $jsonStart) {
            throw "No JSON object found in research:ids-counts output."
        }

        $json = $raw.Substring($jsonStart, $jsonEnd - $jsonStart + 1)
        return ($json | ConvertFrom-Json)
    } catch {
        return [pscustomobject]@{
            available = $false
            error = $_.Exception.Message
        }
    }
}

$evidence = Get-Content -Raw $EvidencePath | ConvertFrom-Json
$backend = $evidence.backend_ids_injection
if (-not $backend) {
    $backend = $evidence.comparison.backend_ids_injection
}

if (-not $backend) {
    throw "Evidence file does not contain comparison.backend_ids_injection."
}

$attackTotal = [int]$evidence.total_attack_requests
if ($attackTotal -le 0 -and $backend.total_attack_requests) {
    $attackTotal = [int]$backend.total_attack_requests
}
$detectedAttacks = [int]$backend.detected_attacks
$normalTotal = [int]$evidence.total_normal_requests
if ($normalTotal -le 0 -and $backend.total_normal_requests) {
    $normalTotal = [int]$backend.total_normal_requests
}
$falsePositives = [int]$backend.false_positives

$scenarioMetrics = New-Object System.Collections.Generic.List[object]
foreach ($scenario in @($backend.per_scenario)) {
    $total = [int]$scenario.total_requests
    $detected = [int]$scenario.backend_alert_occurrences
    $scenarioMetrics.Add([pscustomobject]@{
        scenario_type = $scenario.scenario_type
        expected_alert_type = $scenario.expected_alert_type
        total_requests = $total
        detected_occurrences = $detected
        detection_ci_95 = Get-WilsonInterval -Successes $detected -Total $total
        status_counts = Convert-PropertiesToHashtable $scenario.status_counts
    }) | Out-Null
}

$storage = $null
if (-not $SkipStorageSnapshot) {
    $storage = Get-StorageSnapshot
}

$storageInterpretation = $null
if ($storage -and $storage.PSObject.Properties.Name -contains "dedup_compression_ratio") {
    $storageInterpretation = [pscustomobject]@{
        total_alert_occurrences = [int]$storage.total
        stored_alert_rows = [int]$storage.row_count
        dedup_compression_ratio = [double]$storage.dedup_compression_ratio
        meaning = "A ratio of N means approximately N raw alert occurrences are represented by one stored suspicious_activities row."
        caveat = "Use a storage snapshot captured immediately after the target experiment for final paper numbers."
    }
}

$summary = [ordered]@{
    generated_at = (Get-Date).ToString("s")
    source_evidence = (Resolve-Path $EvidencePath).Path
    script = "scripts/ids-paper-metrics.ps1"
    confidence_interval_method = "Wilson score interval, 95% confidence"
    overall = [ordered]@{
        detection_rate = Get-WilsonInterval -Successes $detectedAttacks -Total $attackTotal
        false_positive_rate = Get-WilsonInterval -Successes $falsePositives -Total $normalTotal
        attack_requests = $attackTotal
        detected_attacks = $detectedAttacks
        normal_requests = $normalTotal
        false_positives = $falsePositives
    }
    per_scenario = $scenarioMetrics
    dedup_storage_snapshot = $storage
    dedup_interpretation = $storageInterpretation
    paper_safe_interpretation = @(
        "Report backend IDS detection with Wilson 95% confidence interval, not only point estimate.",
        "Report false-positive rate with Wilson 95% upper bound because zero false positives still has uncertainty.",
        "Report deduplication separately as an operational scalability metric, not as detection accuracy."
    )
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$outputPath = Join-Path $OutputDir "ids-paper-metrics_$timestamp.json"
$summary | ConvertTo-Json -Depth 20 | Set-Content -Path $outputPath -Encoding UTF8

Write-Host "IDS paper metrics exported: $outputPath"
Write-Host ("Detection rate: {0}/{1} = {2}% (95% CI {3}% - {4}%)" -f `
    $detectedAttacks, $attackTotal, $summary.overall.detection_rate.rate_percent, `
    $summary.overall.detection_rate.lower_percent, $summary.overall.detection_rate.upper_percent)
Write-Host ("False-positive rate: {0}/{1} = {2}% (95% CI {3}% - {4}%)" -f `
    $falsePositives, $normalTotal, $summary.overall.false_positive_rate.rate_percent, `
    $summary.overall.false_positive_rate.lower_percent, $summary.overall.false_positive_rate.upper_percent)

if ($storageInterpretation) {
    Write-Host ("Dedup compression ratio: {0} occurrences / {1} rows = {2}x" -f `
        $storageInterpretation.total_alert_occurrences, `
        $storageInterpretation.stored_alert_rows, `
        $storageInterpretation.dedup_compression_ratio)
} elseif ($storage) {
    Write-Host "Dedup storage snapshot unavailable: $($storage.error)"
}
