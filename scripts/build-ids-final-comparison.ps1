<#
.SYNOPSIS
    Build the final IDS comparison table for thesis/paper evidence.

.OUTPUTS
    docs/evidence/final-paper-comparison/ids-final-comparison_*.json
    docs/evidence/final-paper-comparison/ids-final-comparison_*.csv
    docs/evidence/final-paper-comparison/ids-final-comparison_*.md
#>

param(
    [string]$OfflineComparisonPath = "docs/evidence/final-comparison/final-comparison-results.json",
    [string]$BackendEvidencePath = "",
    [string]$PaperMetricsPath = "",
    [string]$LlmSummaryPath = "",
    [string]$OutputDir = "docs/evidence/final-paper-comparison"
)

$ErrorActionPreference = "Stop"

function Get-LatestFile {
    param([string]$Directory, [string]$Filter)

    $file = Get-ChildItem -Path $Directory -Filter $Filter -File -Recurse -ErrorAction SilentlyContinue |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1
    if ($file) { return $file.FullName }
    return ""
}

function Format-Percent {
    param($Value)

    if ($null -eq $Value -or "$Value" -eq "") { return "-" }
    if ($Value -is [string]) { return $Value }
    return ("{0:N2}%" -f [double]$Value)
}

function New-WilsonInterval {
    param([int]$Successes, [int]$Total)

    if ($Total -le 0) {
        return [pscustomobject]@{ lower_percent = 0; upper_percent = 0 }
    }

    $z = [double]1.959963984540054
    $n = [double]$Total
    $phat = [double]$Successes / $n
    $z2 = $z * $z
    $denominator = 1.0 + ($z2 / $n)
    $center = ($phat + ($z2 / (2.0 * $n))) / $denominator
    $margin = ($z * [math]::Sqrt((($phat * (1.0 - $phat)) / $n) + ($z2 / (4.0 * $n * $n)))) / $denominator

    return [pscustomobject]@{
        lower_percent = [math]::Round([math]::Max(0.0, $center - $margin) * 100, 2)
        upper_percent = [math]::Round([math]::Min(1.0, $center + $margin) * 100, 2)
    }
}

function Add-Row {
    param(
        [System.Collections.Generic.List[object]]$Rows,
        [string]$Mode,
        [string]$EvidenceType,
        [string]$Dataset,
        [string]$SampleSize,
        [string]$Detection,
        [string]$DetectionCi,
        [string]$Precision,
        [string]$Recall,
        [string]$F1,
        [string]$Fpr,
        [string]$FprCi,
        [string]$Latency,
        [string]$Evidence,
        [string]$Interpretation
    )

    $Rows.Add([pscustomobject]@{
        mode = $Mode
        evidence_type = $EvidenceType
        dataset = $Dataset
        sample_size = $SampleSize
        detection_or_accuracy = $Detection
        detection_ci_95 = $DetectionCi
        precision = $Precision
        recall = $Recall
        f1 = $F1
        false_positive_rate = $Fpr
        fpr_ci_95 = $FprCi
        latency = $Latency
        evidence = $Evidence
        interpretation = $Interpretation
    }) | Out-Null
}

if (-not $BackendEvidencePath) {
    $BackendEvidencePath = Get-LatestFile -Directory "docs/evidence/backend-massive-comparison" -Filter "backend-massive-results_*.json"
}
if (-not $PaperMetricsPath) {
    $PaperMetricsPath = Get-LatestFile -Directory "docs/evidence/paper-metrics" -Filter "ids-paper-metrics_*.json"
}
if (-not $LlmSummaryPath) {
    $LlmSummaryPath = Get-LatestFile -Directory "docs/evidence/llm-classification" -Filter "llm-classification-summary_*.json"
}
if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$offline = if (Test-Path $OfflineComparisonPath) { Get-Content -Raw $OfflineComparisonPath | ConvertFrom-Json } else { $null }
$backendEvidence = if ($BackendEvidencePath -and (Test-Path $BackendEvidencePath)) { Get-Content -Raw $BackendEvidencePath | ConvertFrom-Json } else { $null }
$paperMetrics = if ($PaperMetricsPath -and (Test-Path $PaperMetricsPath)) { Get-Content -Raw $PaperMetricsPath | ConvertFrom-Json } else { $null }
$llm = if ($LlmSummaryPath -and (Test-Path $LlmSummaryPath)) { Get-Content -Raw $LlmSummaryPath | ConvertFrom-Json } else { $null }

$rows = New-Object System.Collections.Generic.List[object]

if ($offline) {
    $custom = $offline.datasets.custom_obfuscated
    $det = $custom.deterministic
    $detDetectionCi = New-WilsonInterval -Successes ([int]$det.detected) -Total ([int]$det.total_attacks)
    $detFprCi = New-WilsonInterval -Successes ([int]$det.false_positives) -Total ([int]$custom.normals)
    Add-Row -Rows $rows `
        -Mode "Deterministic simulation" `
        -EvidenceType "Offline labeled dataset" `
        -Dataset "Custom obfuscated IDS dataset" `
        -SampleSize ("{0} samples; {1} attacks; {2} normal" -f $custom.samples, $custom.attacks, $custom.normals) `
        -Detection (Format-Percent $det.detection_rate) `
        -DetectionCi ("{0}% - {1}%" -f $detDetectionCi.lower_percent, $detDetectionCi.upper_percent) `
        -Precision "100.00%" `
        -Recall (Format-Percent $det.detection_rate) `
        -F1 "-" `
        -Fpr (Format-Percent $det.false_positive_rate) `
        -FprCi ("{0}% - {1}%" -f $detFprCi.lower_percent, $detFprCi.upper_percent) `
        -Latency "offline" `
        -Evidence $OfflineComparisonPath `
        -Interpretation "Fast rule-based baseline over labeled payloads; does not exercise Laravel runtime behavior."

    $rf = $custom.ml.random_forest
    Add-Row -Rows $rows `
        -Mode "ML Random Forest" `
        -EvidenceType "Offline labeled dataset" `
        -Dataset "Custom obfuscated IDS dataset" `
        -SampleSize ("{0} samples; {1} attacks; {2} normal" -f $custom.samples, $custom.attacks, $custom.normals) `
        -Detection (Format-Percent $rf.accuracy) `
        -DetectionCi ("CV mean {0}%, std {1}%" -f $rf.cv_accuracy_mean, $rf.cv_accuracy_std) `
        -Precision (Format-Percent $rf.precision) `
        -Recall (Format-Percent $rf.recall) `
        -F1 (Format-Percent $rf.f1) `
        -Fpr "-" `
        -FprCi "-" `
        -Latency "offline" `
        -Evidence $OfflineComparisonPath `
        -Interpretation "Non-LLM ML baseline for scientific comparison; not the deployed runtime IDS."
}

if ($backendEvidence -and $paperMetrics) {
    $backend = $backendEvidence.backend_ids_injection
    $detCi = $paperMetrics.overall.detection_rate
    $fprCi = $paperMetrics.overall.false_positive_rate
    Add-Row -Rows $rows `
        -Mode "Backend IDS real injection" `
        -EvidenceType "Real Laravel backend injection" `
        -Dataset "9000 OWASP-aligned attacks + 1000 normal LMS requests" `
        -SampleSize ("{0} attacks; {1} normal" -f $backendEvidence.total_attack_requests, $backendEvidence.total_normal_requests) `
        -Detection (Format-Percent $backend.detection_rate) `
        -DetectionCi ("{0}% - {1}%" -f $detCi.lower_percent, $detCi.upper_percent) `
        -Precision "-" `
        -Recall (Format-Percent $backend.detection_rate) `
        -F1 "-" `
        -Fpr (Format-Percent $backend.false_positive_rate) `
        -FprCi ("{0}% - {1}%" -f $fprCi.lower_percent, $fprCi.upper_percent) `
        -Latency ("{0}s total run" -f $backend.elapsed_seconds) `
        -Evidence $BackendEvidencePath `
        -Interpretation "Strongest deployed-system evidence because it exercises middleware, routes, validation, rate limits, logging, and deduplication."
}

if ($llm) {
    $exactCi = $llm.exact_label_accuracy_ci_95
    $attackCi = $llm.attack_detection_ci_95
    $fprCi = $llm.false_positive_ci_95
    $llmEvidenceType = if ([int]$llm.total_cases -ge 1000) { "LLM classification large-scale run" } else { "LLM classification pilot" }
    Add-Row -Rows $rows `
        -Mode "LLM-only raw log classification" `
        -EvidenceType $llmEvidenceType `
        -Dataset "Raw IDS log snippets with hidden ground truth" `
        -SampleSize ("{0} cases; {1} attacks; {2} normal" -f $llm.total_cases, $llm.attack_cases, $llm.normal_cases) `
        -Detection ("Exact {0:P2}; attack detection {1:P2}" -f $llm.exact_label_accuracy, $llm.attack_detection_rate) `
        -DetectionCi ("Exact {0}% - {1}%; attack {2}% - {3}%" -f $exactCi.lower_percent, $exactCi.upper_percent, $attackCi.lower_percent, $attackCi.upper_percent) `
        -Precision ("Macro {0:P2}" -f $llm.macro_precision) `
        -Recall ("Macro {0:P2}" -f $llm.macro_recall) `
        -F1 ("Macro {0:P2}" -f $llm.macro_f1) `
        -Fpr ("{0:P2}" -f $llm.false_positive_rate) `
        -FprCi ("{0}% - {1}%" -f $fprCi.lower_percent, $fprCi.upper_percent) `
        -Latency ("avg {0}ms; p50 {1}ms; p95 {2}ms" -f $llm.average_latency_ms, $llm.latency_p50_ms, $llm.latency_p95_ms) `
        -Evidence $LlmSummaryPath `
        -Interpretation "Shows independent LLM classification/triage ability; use sample size to distinguish pilot from large-scale evidence."
}

if ($backendEvidence -and $paperMetrics -and $llm) {
    Add-Row -Rows $rows `
        -Mode "Hybrid Gurita IDS" `
        -EvidenceType "Architecture-level synthesis" `
        -Dataset "Backend runtime IDS + LLM triage evidence" `
        -SampleSize ("Backend {0} attacks; LLM {1} cases" -f $backendEvidence.total_attack_requests, $llm.total_cases) `
        -Detection ("Runtime IDS {0}%; LLM attack triage {1:P2}" -f $backendEvidence.backend_ids_injection.detection_rate, $llm.attack_detection_rate) `
        -DetectionCi ("Runtime {0}% - {1}%; LLM attack {2}% - {3}%" -f $paperMetrics.overall.detection_rate.lower_percent, $paperMetrics.overall.detection_rate.upper_percent, $llm.attack_detection_ci_95.lower_percent, $llm.attack_detection_ci_95.upper_percent) `
        -Precision ("LLM macro {0:P2}" -f $llm.macro_precision) `
        -Recall ("Runtime {0}%; LLM macro {1:P2}" -f $backendEvidence.backend_ids_injection.detection_rate, $llm.macro_recall) `
        -F1 ("LLM macro {0:P2}" -f $llm.macro_f1) `
        -Fpr ("Runtime {0}%; LLM {1:P2}" -f $backendEvidence.backend_ids_injection.false_positive_rate, $llm.false_positive_rate) `
        -FprCi ("Runtime {0}% - {1}%; LLM {2}% - {3}%" -f $paperMetrics.overall.false_positive_rate.lower_percent, $paperMetrics.overall.false_positive_rate.upper_percent, $llm.false_positive_ci_95.lower_percent, $llm.false_positive_ci_95.upper_percent) `
        -Latency ("LLM p95 {0}ms; backend run {1}s" -f $llm.latency_p95_ms, $backendEvidence.backend_ids_injection.elapsed_seconds) `
        -Evidence "$BackendEvidencePath; $LlmSummaryPath" `
        -Interpretation "Safest claim: deterministic backend IDS performs real-time detection while the LLM assists classification, prioritization, and triage."
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$jsonPath = Join-Path $OutputDir "ids-final-comparison_$timestamp.json"
$csvPath = Join-Path $OutputDir "ids-final-comparison_$timestamp.csv"
$mdPath = Join-Path $OutputDir "ids-final-comparison_$timestamp.md"

$result = [ordered]@{
    generated_at = (Get-Date).ToString("s")
    script = "scripts/build-ids-final-comparison.ps1"
    source_files = [ordered]@{
        offline_comparison = $OfflineComparisonPath
        backend_evidence = $BackendEvidencePath
        paper_metrics = $PaperMetricsPath
        llm_summary = $LlmSummaryPath
    }
    rows = $rows
    claim_boundary = @(
        "Backend IDS real injection is the primary deployed-system evidence.",
        "LLM-only classification is separate evidence for LLM assistance; do not merge it into deterministic detection rate.",
        "Hybrid IDS should be framed as layered detection plus LLM triage, not autonomous AI mitigation."
    )
}

$result | ConvertTo-Json -Depth 12 | Set-Content -Path $jsonPath -Encoding UTF8
$rows | Export-Csv -NoTypeInformation -Path $csvPath -Encoding UTF8

$markdown = New-Object System.Collections.Generic.List[string]
$markdown.Add("# IDS Final Comparison Table") | Out-Null
$markdown.Add("") | Out-Null
$markdown.Add("| Mode | Evidence | Sample size | Detection / accuracy | Detection 95% CI | Precision | Recall | F1 | FPR | FPR 95% CI | Latency |") | Out-Null
$markdown.Add("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |") | Out-Null
foreach ($row in $rows) {
    $markdown.Add("| $($row.mode) | $($row.evidence_type) | $($row.sample_size) | $($row.detection_or_accuracy) | $($row.detection_ci_95) | $($row.precision) | $($row.recall) | $($row.f1) | $($row.false_positive_rate) | $($row.fpr_ci_95) | $($row.latency) |") | Out-Null
}
$markdown.Add("") | Out-Null
$markdown.Add("## Claim Boundary") | Out-Null
$markdown.Add("") | Out-Null
foreach ($claim in $result.claim_boundary) {
    $markdown.Add("- $claim") | Out-Null
}
$markdown | Set-Content -Path $mdPath -Encoding UTF8

Write-Host "Final comparison JSON: $jsonPath"
Write-Host "Final comparison CSV:  $csvPath"
Write-Host "Final comparison MD:   $mdPath"
