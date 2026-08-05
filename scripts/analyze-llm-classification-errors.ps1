<#
.SYNOPSIS
    Generate error analysis for LLM-only IDS classification evidence.

.OUTPUTS
    docs/evidence/llm-classification/error-analysis/llm-error-analysis_*.json
    docs/evidence/llm-classification/error-analysis/llm-error-analysis_*.md
#>

param(
    [string]$SummaryPath = "",
    [string]$RawPath = "",
    [string]$OutputDir = "docs/evidence/llm-classification/error-analysis"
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

function Format-Rate {
    param([double]$Value)
    return ("{0:N2}%" -f ($Value * 100))
}

if (-not $SummaryPath) {
    $SummaryPath = Get-LatestFile -Directory "docs/evidence/llm-classification" -Filter "llm-classification-summary_*.json"
}
if (-not (Test-Path $SummaryPath)) {
    throw "Summary path not found: $SummaryPath"
}

$summary = Get-Content -Raw $SummaryPath | ConvertFrom-Json

if (-not $RawPath) {
    $RawPath = $summary.output_files.raw_json
}
if (-not $RawPath -or -not (Test-Path $RawPath)) {
    throw "Raw path not found: $RawPath"
}

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$parsedRows = Get-Content -Raw $RawPath | ConvertFrom-Json
if ($parsedRows -is [array]) {
    $rows = $parsedRows
} else {
    $rows = @($parsedRows)
}
$total = $rows.Count
$errors = @($rows | Where-Object { $_.expected_label -ne $_.predicted_label })
$unknowns = @($rows | Where-Object { $_.predicted_label -eq "unknown" })
$normalRows = @($rows | Where-Object { $_.expected_label -eq "normal_traffic" })
$falsePositives = @($normalRows | Where-Object { $_.predicted_label -ne "normal_traffic" -and $_.predicted_label -ne "unknown" })
$attackRows = @($rows | Where-Object { $_.expected_label -ne "normal_traffic" })
$missedAttacks = @($attackRows | Where-Object { $_.predicted_label -eq "normal_traffic" -or $_.predicted_label -eq "unknown" })

$byExpected = New-Object System.Collections.Generic.List[object]
foreach ($label in ($rows.expected_label | Sort-Object -Unique)) {
    $labelRows = @($rows | Where-Object { $_.expected_label -eq $label })
    $labelErrors = @($labelRows | Where-Object { $_.expected_label -ne $_.predicted_label })
    $labelUnknowns = @($labelRows | Where-Object { $_.predicted_label -eq "unknown" })
    $topPredictions = $labelRows |
        Group-Object predicted_label |
        Sort-Object Count -Descending |
        Select-Object -First 5 Name, Count

    $byExpected.Add([pscustomobject]@{
        expected_label = $label
        total = $labelRows.Count
        correct = $labelRows.Count - $labelErrors.Count
        errors = $labelErrors.Count
        error_rate = if ($labelRows.Count -gt 0) { [math]::Round($labelErrors.Count / $labelRows.Count, 4) } else { 0 }
        unknown_count = $labelUnknowns.Count
        unknown_rate = if ($labelRows.Count -gt 0) { [math]::Round($labelUnknowns.Count / $labelRows.Count, 4) } else { 0 }
        top_predictions = $topPredictions
    }) | Out-Null
}

$confusionPairs = $errors |
    Group-Object @{ Expression = { "$($_.expected_label) -> $($_.predicted_label)" } } |
    Sort-Object Count -Descending |
    Select-Object -First 20 @{ Name = "pair"; Expression = { $_.Name } }, Count

$httpStatusBreakdown = $rows |
    Group-Object http_status |
    Sort-Object Count -Descending |
    Select-Object @{ Name = "http_status"; Expression = { $_.Name } }, Count

$batchParseFailures = $rows |
    Where-Object { $_.predicted_label -eq "unknown" -and $_.raw_response -match "missing from batch response" } |
    Group-Object batch_index |
    Sort-Object Count -Descending |
    Select-Object @{ Name = "batch_index"; Expression = { $_.Name } }, Count

$falsePositiveInterpretation = if ($falsePositives.Count -eq 0) {
    "No normal-traffic false positives were observed in this run, supporting the current prompt's ability to preserve benign LMS activity."
} else {
    "False positives on normal traffic support keeping LLM classification advisory, not as synchronous blocking."
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$jsonPath = Join-Path $OutputDir "llm-error-analysis_$timestamp.json"
$mdPath = Join-Path $OutputDir "llm-error-analysis_$timestamp.md"

$analysis = [ordered]@{
    generated_at = (Get-Date).ToString("s")
    script = "scripts/analyze-llm-classification-errors.ps1"
    source_summary = (Resolve-Path $SummaryPath).Path
    source_raw = (Resolve-Path $RawPath).Path
    total_cases = $total
    exact_label_accuracy = $summary.exact_label_accuracy
    attack_detection_rate = $summary.attack_detection_rate
    false_positive_rate = $summary.false_positive_rate
    macro_precision = $summary.macro_precision
    macro_recall = $summary.macro_recall
    macro_f1 = $summary.macro_f1
    latency_p50_ms = $summary.latency_p50_ms
    latency_p95_ms = $summary.latency_p95_ms
    total_errors = $errors.Count
    unknown_predictions = $unknowns.Count
    false_positives = $falsePositives.Count
    missed_attacks = $missedAttacks.Count
    by_expected_label = $byExpected
    top_confusion_pairs = $confusionPairs
    http_status_breakdown = $httpStatusBreakdown
    batch_parse_failures = $batchParseFailures
    paper_interpretation = @(
        "LLM-only classification is useful for attack triage but weaker than backend deterministic IDS.",
        "Unknown outputs and batch parsing failures are operational limitations of using an LLM as a classifier.",
        $falsePositiveInterpretation,
        "High p95 latency supports using LLM analysis asynchronously for auditor workflows."
    )
}

$analysis | ConvertTo-Json -Depth 14 | Set-Content -Path $jsonPath -Encoding UTF8

$md = New-Object System.Collections.Generic.List[string]
$md.Add("# LLM Classification Error Analysis") | Out-Null
$md.Add("") | Out-Null
$md.Add("Source summary: $SummaryPath") | Out-Null
$md.Add("Source raw: $RawPath") | Out-Null
$md.Add("") | Out-Null
$md.Add("## Summary") | Out-Null
$md.Add("") | Out-Null
$md.Add("| Metric | Value |") | Out-Null
$md.Add("| --- | ---: |") | Out-Null
$md.Add("| Total cases | $total |") | Out-Null
$md.Add("| Exact label accuracy | $(Format-Rate $summary.exact_label_accuracy) |") | Out-Null
$md.Add("| Attack detection rate | $(Format-Rate $summary.attack_detection_rate) |") | Out-Null
$md.Add("| False-positive rate | $(Format-Rate $summary.false_positive_rate) |") | Out-Null
$md.Add("| Macro precision | $(Format-Rate $summary.macro_precision) |") | Out-Null
$md.Add("| Macro recall | $(Format-Rate $summary.macro_recall) |") | Out-Null
$md.Add("| Macro F1 | $(Format-Rate $summary.macro_f1) |") | Out-Null
$md.Add("| Total errors | $($errors.Count) |") | Out-Null
$md.Add("| Unknown predictions | $($unknowns.Count) |") | Out-Null
$md.Add("| False positives | $($falsePositives.Count) |") | Out-Null
$md.Add("| Missed attacks | $($missedAttacks.Count) |") | Out-Null
$md.Add("| Latency p50 | $($summary.latency_p50_ms) ms |") | Out-Null
$md.Add("| Latency p95 | $($summary.latency_p95_ms) ms |") | Out-Null
$md.Add("") | Out-Null
$md.Add("## Error By Expected Label") | Out-Null
$md.Add("") | Out-Null
$md.Add("| Expected label | Total | Correct | Errors | Error rate | Unknown |") | Out-Null
$md.Add("| --- | ---: | ---: | ---: | ---: | ---: |") | Out-Null
foreach ($item in $byExpected) {
    $md.Add("| $($item.expected_label) | $($item.total) | $($item.correct) | $($item.errors) | $(Format-Rate $item.error_rate) | $($item.unknown_count) |") | Out-Null
}
$md.Add("") | Out-Null
$md.Add("## Top Confusion Pairs") | Out-Null
$md.Add("") | Out-Null
$md.Add("| Pair | Count |") | Out-Null
$md.Add("| --- | ---: |") | Out-Null
foreach ($pair in $confusionPairs) {
    $md.Add("| $($pair.pair) | $($pair.Count) |") | Out-Null
}
$md.Add("") | Out-Null
$md.Add("## Interpretation") | Out-Null
$md.Add("") | Out-Null
foreach ($line in $analysis.paper_interpretation) {
    $md.Add("- $line") | Out-Null
}

$md | Set-Content -Path $mdPath -Encoding UTF8

Write-Host "LLM error analysis JSON: $jsonPath"
Write-Host "LLM error analysis MD:   $mdPath"
Write-Host ("Errors: {0}/{1}; unknown={2}; false positives={3}; missed attacks={4}" -f $errors.Count, $total, $unknowns.Count, $falsePositives.Count, $missedAttacks.Count)
