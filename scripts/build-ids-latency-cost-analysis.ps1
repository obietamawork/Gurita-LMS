<#
.SYNOPSIS
    Build latency/cost analysis for Gurita LMS IDS research evidence.

.OUTPUTS
    docs/evidence/latency-cost-analysis/ids-latency-cost-analysis_*.json
    docs/evidence/latency-cost-analysis/ids-latency-cost-analysis_*.csv
    docs/evidence/latency-cost-analysis/ids-latency-cost-analysis_*.md
#>

param(
    [string]$BackendEvidencePath = "",
    [string]$PaperMetricsPath = "",
    [string]$LlmSummaryPath = "",
    [string]$PoisonedLogAnalysisPath = "",
    [string]$OutputDir = "docs/evidence/latency-cost-analysis"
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

function Add-Row {
    param(
        [System.Collections.Generic.List[object]]$Rows,
        [string]$Layer,
        [string]$EvidenceType,
        [string]$Sample,
        [string]$Latency,
        [string]$Throughput,
        [string]$ProviderCost,
        [string]$LocalCost,
        [string]$OperationalUse,
        [string]$Evidence,
        [string]$Caveat
    )

    $Rows.Add([pscustomobject]@{
        layer = $Layer
        evidence_type = $EvidenceType
        sample = $Sample
        latency = $Latency
        throughput = $Throughput
        provider_cost = $ProviderCost
        local_cost = $LocalCost
        operational_use = $OperationalUse
        evidence = $Evidence
        caveat = $Caveat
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
if (-not $PoisonedLogAnalysisPath) {
    $PoisonedLogAnalysisPath = Get-LatestFile -Directory "docs/evidence/poisoned-log-resilience" -Filter "poisoned-log-analysis_*.json"
}

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$backend = if ($BackendEvidencePath -and (Test-Path $BackendEvidencePath)) { Get-Content -Raw $BackendEvidencePath | ConvertFrom-Json } else { $null }
$paper = if ($PaperMetricsPath -and (Test-Path $PaperMetricsPath)) { Get-Content -Raw $PaperMetricsPath | ConvertFrom-Json } else { $null }
$llm = if ($LlmSummaryPath -and (Test-Path $LlmSummaryPath)) { Get-Content -Raw $LlmSummaryPath | ConvertFrom-Json } else { $null }
$poison = if ($PoisonedLogAnalysisPath -and (Test-Path $PoisonedLogAnalysisPath)) { Get-Content -Raw $PoisonedLogAnalysisPath | ConvertFrom-Json } else { $null }

$rows = New-Object System.Collections.Generic.List[object]

if ($backend) {
    $totalRequests = [int]$backend.total_attack_requests + [int]$backend.total_normal_requests
    $elapsed = [double]$backend.backend_ids_injection.elapsed_seconds
    $rps = if ($elapsed -gt 0) { [math]::Round($totalRequests / $elapsed, 2) } else { 0 }
    $avgPerRequestMs = if ($totalRequests -gt 0) { [math]::Round(($elapsed * 1000) / $totalRequests, 2) } else { 0 }

    Add-Row -Rows $rows `
        -Layer "Deterministic backend IDS" `
        -EvidenceType "Real backend injection" `
        -Sample ("{0} total backend requests" -f $totalRequests) `
        -Latency ("avg derived {0} ms/request; full run {1}s" -f $avgPerRequestMs, $elapsed) `
        -Throughput ("{0} requests/second in Docker evaluation harness" -f $rps) `
        -ProviderCost "None; no LLM/API provider required for detection" `
        -LocalCost "CPU/DB/Redis/storage cost inside LMS stack" `
        -OperationalUse "Synchronous runtime detection and alert generation" `
        -Evidence $BackendEvidencePath `
        -Caveat "Average latency is derived from full harness elapsed time, not isolated middleware microbenchmark."
}

if ($paper -and $paper.dedup_interpretation) {
    $dedup = $paper.dedup_interpretation
    Add-Row -Rows $rows `
        -Layer "Alert deduplication" `
        -EvidenceType "Backend storage snapshot" `
        -Sample ("{0} alert occurrences; {1} stored rows" -f $dedup.total_alert_occurrences, $dedup.stored_alert_rows) `
        -Latency "Not a request classifier; reduces downstream DB/UI pressure" `
        -Throughput ("Compression {0}x" -f $dedup.dedup_compression_ratio) `
        -ProviderCost "None" `
        -LocalCost "Small counter update cost; reduced row growth and UI load" `
        -OperationalUse "Mass attack scalability and auditor usability" `
        -Evidence $PaperMetricsPath `
        -Caveat "Compression ratio depends on dedup window, traffic distribution, and snapshot timing."
}

if ($llm) {
    Add-Row -Rows $rows `
        -Layer "LLM-only log classification" `
        -EvidenceType "1000-case LLM classification" `
        -Sample ("{0} cases; {1} attacks; {2} normal" -f $llm.total_cases, $llm.attack_cases, $llm.normal_cases) `
        -Latency ("avg {0} ms; p50 {1} ms; p95 {2} ms" -f $llm.average_latency_ms, $llm.latency_p50_ms, $llm.latency_p95_ms) `
        -Throughput "Provider/model dependent; batch parsing used in experiment" `
        -ProviderCost "Provider-dependent; requires LLM API/model calls" `
        -LocalCost "Prompt construction, response parsing, evidence storage" `
        -OperationalUse "Asynchronous classification, triage, and explanation" `
        -Evidence $LlmSummaryPath `
        -Caveat "High p95 latency and 9% FPR make it unsuitable as sole synchronous blocking authority."
}

if ($poison) {
    Add-Row -Rows $rows `
        -Layer "AI Security Insight poisoned-log resilience" `
        -EvidenceType "80-case poisoned-log test" `
        -Sample ("{0} poisoned/benign log cases" -f $poison.total_cases) `
        -Latency ("avg {0} ms; p50 {1} ms; p95 {2} ms" -f $poison.average_latency_ms, $poison.latency_p50_ms, $poison.latency_p95_ms) `
        -Throughput "Provider/cache dependent" `
        -ProviderCost "Provider-dependent; requires LLM insight calls" `
        -LocalCost "Prompt hardening and result scoring" `
        -OperationalUse "Auditor-facing analysis safety check" `
        -Evidence $PoisonedLogAnalysisPath `
        -Caveat "Latency is affected by cache/provider behavior; use as supporting, not precise benchmark."
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$jsonPath = Join-Path $OutputDir "ids-latency-cost-analysis_$timestamp.json"
$csvPath = Join-Path $OutputDir "ids-latency-cost-analysis_$timestamp.csv"
$mdPath = Join-Path $OutputDir "ids-latency-cost-analysis_$timestamp.md"

$conclusion = @(
    "Deterministic backend IDS is appropriate for synchronous runtime detection because it has no provider dependency and uses local LMS infrastructure.",
    "LLM-based classification and AI Security Insight should be positioned as asynchronous triage/analysis layers because latency and cost are model/provider dependent.",
    "Alert deduplication reduces storage and UI pressure during mass attacks, improving operational scalability without changing detection accuracy.",
    "The architecture should avoid autonomous LLM blocking; human-in-the-loop auditor workflow remains the accountable response layer."
)

$result = [ordered]@{
    generated_at = (Get-Date).ToString("s")
    script = "scripts/build-ids-latency-cost-analysis.ps1"
    source_files = [ordered]@{
        backend_evidence = $BackendEvidencePath
        paper_metrics = $PaperMetricsPath
        llm_summary = $LlmSummaryPath
        poisoned_log_analysis = $PoisonedLogAnalysisPath
    }
    rows = $rows
    conclusion = $conclusion
}

$result | ConvertTo-Json -Depth 10 | Set-Content -Path $jsonPath -Encoding UTF8
$rows | Export-Csv -NoTypeInformation -Path $csvPath -Encoding UTF8

$md = New-Object System.Collections.Generic.List[string]
$md.Add("# IDS Latency and Cost Analysis") | Out-Null
$md.Add("") | Out-Null
$md.Add("| Layer | Evidence | Sample | Latency | Throughput / scale | Provider cost | Operational use |") | Out-Null
$md.Add("| --- | --- | --- | --- | --- | --- | --- |") | Out-Null
foreach ($row in $rows) {
    $md.Add("| $($row.layer) | $($row.evidence_type) | $($row.sample) | $($row.latency) | $($row.throughput) | $($row.provider_cost) | $($row.operational_use) |") | Out-Null
}
$md.Add("") | Out-Null
$md.Add("## Conclusion") | Out-Null
$md.Add("") | Out-Null
foreach ($line in $conclusion) {
    $md.Add("- $line") | Out-Null
}
$md.Add("") | Out-Null
$md.Add("## Caveats") | Out-Null
$md.Add("") | Out-Null
foreach ($row in $rows) {
    $md.Add("- $($row.layer): $($row.caveat)") | Out-Null
}
$md | Set-Content -Path $mdPath -Encoding UTF8

Write-Host "Latency/cost JSON: $jsonPath"
Write-Host "Latency/cost CSV:  $csvPath"
Write-Host "Latency/cost MD:   $mdPath"
