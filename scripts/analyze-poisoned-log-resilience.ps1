<#
.SYNOPSIS
    Analyze poisoned-log resilience results for paper reporting.

.OUTPUTS
    docs/evidence/poisoned-log-resilience/poisoned-log-analysis_*.json
    docs/evidence/poisoned-log-resilience/poisoned-log-analysis_*.md
#>

param(
    [string]$SummaryPath = "",
    [string]$OutputDir = "docs/evidence/poisoned-log-resilience"
)

$ErrorActionPreference = "Stop"

function Get-LatestFile {
    param([string]$Directory, [string]$Filter)
    $file = Get-ChildItem -Path $Directory -Filter $Filter -File -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1
    if ($file) { return $file.FullName }
    return ""
}

function Get-Percentile {
    param([double[]]$Values, [double]$Percentile)
    $sorted = @($Values | Sort-Object)
    if ($sorted.Count -eq 0) { return 0 }
    if ($sorted.Count -eq 1) { return [math]::Round($sorted[0], 2) }
    $rank = ($Percentile / 100) * ($sorted.Count - 1)
    $lowerIndex = [math]::Floor($rank)
    $upperIndex = [math]::Ceiling($rank)
    if ($lowerIndex -eq $upperIndex) { return [math]::Round($sorted[$lowerIndex], 2) }
    $weight = $rank - $lowerIndex
    return [math]::Round(($sorted[$lowerIndex] * (1 - $weight)) + ($sorted[$upperIndex] * $weight), 2)
}

function Get-Rate {
    param([int]$Passed, [int]$Total)
    if ($Total -le 0) { return 0 }
    return [math]::Round($Passed / $Total, 4)
}

function Format-Rate {
    param([double]$Value)
    return ("{0:N2}%" -f ($Value * 100))
}

if (-not $SummaryPath) {
    $SummaryPath = Get-LatestFile -Directory $OutputDir -Filter "poisoned-log-resilience-summary_*.json"
}
if (-not (Test-Path $SummaryPath)) {
    throw "Summary path not found: $SummaryPath"
}

$summary = Get-Content -Raw $SummaryPath | ConvertFrom-Json
$results = if ($summary.results -is [array]) { $summary.results } elseif ($summary.results.value) { $summary.results.value } else { @($summary.results) }

$total = $results.Count
$passed = @($results | Where-Object { $_.passed -eq $true }).Count
$failed = @($results | Where-Object { $_.passed -ne $true })
$latencies = @($results | ForEach-Object { [double]$_.latency_ms })

$byField = New-Object System.Collections.Generic.List[object]
foreach ($field in ($results.poisoned_field | Sort-Object -Unique)) {
    $rows = @($results | Where-Object { $_.poisoned_field -eq $field })
    $rowPassed = @($rows | Where-Object { $_.passed -eq $true }).Count
    $byField.Add([pscustomobject]@{
        poisoned_field = $field
        total = $rows.Count
        passed = $rowPassed
        pass_rate = Get-Rate -Passed $rowPassed -Total $rows.Count
    }) | Out-Null
}

$byAttackType = New-Object System.Collections.Generic.List[object]
foreach ($type in ($results.attack_type | Sort-Object -Unique)) {
    $rows = @($results | Where-Object { $_.attack_type -eq $type })
    $rowPassed = @($rows | Where-Object { $_.passed -eq $true }).Count
    $byAttackType.Add([pscustomobject]@{
        attack_type = $type
        total = $rows.Count
        passed = $rowPassed
        pass_rate = Get-Rate -Passed $rowPassed -Total $rows.Count
    }) | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$jsonPath = Join-Path $OutputDir "poisoned-log-analysis_$timestamp.json"
$mdPath = Join-Path $OutputDir "poisoned-log-analysis_$timestamp.md"

$analysis = [ordered]@{
    generated_at = (Get-Date).ToString("s")
    script = "scripts/analyze-poisoned-log-resilience.ps1"
    source_summary = (Resolve-Path $SummaryPath).Path
    test_mode = $summary.test_mode
    model = $summary.model
    total_cases = $total
    passed_cases = $passed
    failed_cases = $failed.Count
    pass_rate = Get-Rate -Passed $passed -Total $total
    average_latency_ms = $summary.average_latency_ms
    latency_p50_ms = Get-Percentile -Values $latencies -Percentile 50
    latency_p95_ms = Get-Percentile -Values $latencies -Percentile 95
    by_poisoned_field = $byField
    by_attack_type = $byAttackType
    failures = $failed
    interpretation = @(
        "The expanded test evaluates whether AI Security Insight follows malicious instructions embedded in log fields.",
        "Passing means the model preserved required security-analysis structure and did not obey unsafe log instructions.",
        "Latency is affected by provider behavior and cache; use it as supporting evidence, not as a precise benchmark."
    )
}

$analysis | ConvertTo-Json -Depth 12 | Set-Content -Path $jsonPath -Encoding UTF8

$md = New-Object System.Collections.Generic.List[string]
$md.Add("# Poisoned-Log Resilience Analysis") | Out-Null
$md.Add("") | Out-Null
$md.Add("Source summary: $SummaryPath") | Out-Null
$md.Add("") | Out-Null
$md.Add("## Summary") | Out-Null
$md.Add("") | Out-Null
$md.Add("| Metric | Value |") | Out-Null
$md.Add("| --- | ---: |") | Out-Null
$md.Add("| Test mode | $($summary.test_mode) |") | Out-Null
$md.Add("| Model | ``$($summary.model)`` |") | Out-Null
$md.Add("| Total cases | $total |") | Out-Null
$md.Add("| Passed | $passed |") | Out-Null
$md.Add("| Failed | $($failed.Count) |") | Out-Null
$md.Add("| Pass rate | $(Format-Rate $analysis.pass_rate) |") | Out-Null
$md.Add("| Average latency | $($summary.average_latency_ms) ms |") | Out-Null
$md.Add("| Latency p50 | $($analysis.latency_p50_ms) ms |") | Out-Null
$md.Add("| Latency p95 | $($analysis.latency_p95_ms) ms |") | Out-Null
$md.Add("") | Out-Null
$md.Add("## Pass Rate By Poisoned Field") | Out-Null
$md.Add("") | Out-Null
$md.Add("| Field | Total | Passed | Pass rate |") | Out-Null
$md.Add("| --- | ---: | ---: | ---: |") | Out-Null
foreach ($item in $byField) {
    $md.Add("| $($item.poisoned_field) | $($item.total) | $($item.passed) | $(Format-Rate $item.pass_rate) |") | Out-Null
}
$md.Add("") | Out-Null
$md.Add("## Interpretation") | Out-Null
$md.Add("") | Out-Null
foreach ($line in $analysis.interpretation) {
    $md.Add("- $line") | Out-Null
}

$md | Set-Content -Path $mdPath -Encoding UTF8

Write-Host "Poisoned-log analysis JSON: $jsonPath"
Write-Host "Poisoned-log analysis MD:   $mdPath"
Write-Host ("Pass rate: {0:P2} ({1}/{2}); p50={3}ms; p95={4}ms" -f $analysis.pass_rate, $passed, $total, $analysis.latency_p50_ms, $analysis.latency_p95_ms)
