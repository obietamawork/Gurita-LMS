param(
    [string]$EvidenceRoot = "docs/evidence/model-sensitivity",
    [string]$ManifestPath = ""
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($ManifestPath)) {
    $manifestFile = Get-ChildItem -Path $EvidenceRoot -Filter "model-sensitivity-1000-manifest_*.json" |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1
    if (-not $manifestFile) {
        throw "No successful equal-N model-sensitivity manifest exists."
    }
    $ManifestPath = $manifestFile.FullName
}

$manifest = Get-Content -Raw $ManifestPath | ConvertFrom-Json
$runs = @($manifest.runs)
if ($runs.Count -ne 2) {
    throw "Expected exactly two model runs, found $($runs.Count)."
}

$rows = New-Object System.Collections.Generic.List[object]
$caseSequences = New-Object System.Collections.Generic.List[object]

foreach ($run in $runs) {
    $rawPath = [string]$run.raw_evidence
    $summaryPath = [string]$run.summary_evidence
    if (-not (Test-Path $rawPath) -or -not (Test-Path $summaryPath)) {
        throw "Manifest evidence is missing for $($run.model)."
    }

    $raw = @((Get-Content -Raw $rawPath | ConvertFrom-Json) | ForEach-Object { $_ })
    $summary = Get-Content -Raw $summaryPath | ConvertFrom-Json
    if ($raw.Count -ne 1000 -or [int]$summary.metrics.total_cases -ne 1000) {
        throw "Equal-N validation failed for $($run.model)."
    }

    $invalid = @($raw | Where-Object { [int]$_.http_status -in @(400, 403, 422) })
    if ($invalid.Count -gt 0) {
        throw "Request validation failed for $($run.model): $($invalid.Count) invalid cases."
    }

    $caseSequences.Add(@($raw | ForEach-Object { "$($_.case_id)|$($_.expected_label)" }))
    $httpFailures = @($raw | Where-Object { [int]$_.http_status -ne 200 })
    $parserOrProvider = @($raw | Where-Object {
        -not [string]::IsNullOrWhiteSpace([string]$_.error) -or
        [string]$_.predicted_label -eq "unknown"
    })

    $rows.Add([pscustomobject]@{
        model = [string]$run.model
        cases = $raw.Count
        exact_accuracy_percent = [double]$summary.metrics.exact_label_accuracy_ci_95.rate_percent
        exact_accuracy_ci_lower_percent = [double]$summary.metrics.exact_label_accuracy_ci_95.lower_percent
        exact_accuracy_ci_upper_percent = [double]$summary.metrics.exact_label_accuracy_ci_95.upper_percent
        attack_detection_percent = [double]$summary.metrics.attack_detection_ci_95.rate_percent
        attack_detection_ci_lower_percent = [double]$summary.metrics.attack_detection_ci_95.lower_percent
        attack_detection_ci_upper_percent = [double]$summary.metrics.attack_detection_ci_95.upper_percent
        false_positive_percent = [double]$summary.metrics.false_positive_ci_95.rate_percent
        false_positive_ci_lower_percent = [double]$summary.metrics.false_positive_ci_95.lower_percent
        false_positive_ci_upper_percent = [double]$summary.metrics.false_positive_ci_95.upper_percent
        macro_f1_percent = [math]::Round(100 * [double]$summary.metrics.macro_f1, 2)
        average_latency_ms = [double]$summary.metrics.average_latency_ms
        latency_p50_ms = [double]$summary.metrics.latency_p50_ms
        latency_p95_ms = [double]$summary.metrics.latency_p95_ms
        non_200_cases = $httpFailures.Count
        timeout_or_error_cases = [int]$summary.metrics.timeout_or_error_cases
        unknown_or_error_cases = $parserOrProvider.Count
        raw_evidence = $rawPath
        summary_evidence = $summaryPath
    })
}

$sequencesMatch = (
    (Compare-Object -ReferenceObject $caseSequences[0] -DifferenceObject $caseSequences[1] -SyncWindow 0).Count -eq 0
)
if (-not $sequencesMatch) {
    throw "The two model runs do not contain the same ordered case sequence."
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$jsonPath = Join-Path $EvidenceRoot "model-sensitivity-equal-n-comparison_$timestamp.json"
$mdPath = Join-Path $EvidenceRoot "model-sensitivity-equal-n-comparison_$timestamp.md"

$result = [pscustomobject]@{
    generated_at = (Get-Date).ToString("o")
    source_manifest = $ManifestPath
    same_ordered_cases = $sequencesMatch
    cases_per_model = 1000
    confidence_interval = "Wilson 95%"
    token_and_cost_availability = [string]$manifest.generation.token_and_cost_availability
    interpretation = "Model sensitivity is evidence that the LLM layer is model-dependent. It is not evidence that an LLM should autonomously block requests; the deterministic backend IDS remains authoritative."
    models = $rows
}
$result | ConvertTo-Json -Depth 10 | Set-Content -Encoding UTF8 $jsonPath

$lines = New-Object System.Collections.Generic.List[string]
$lines.Add("# Equal-N IDS LLM Model-Sensitivity Comparison")
$lines.Add("")
$lines.Add("Both models processed the same ordered 1,000 cases. Cache responses were explicitly removed between models, request-validation failures were prohibited, and Wilson 95% intervals are reported for binomial rates.")
$lines.Add("")
$lines.Add("| Model | N | Exact accuracy (95% CI) | Attack detection (95% CI) | FPR (95% CI) | Macro F1 | Avg / p50 / p95 latency | Non-200 | Timeout/error | Unknown/error |")
$lines.Add("| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |")
foreach ($row in $rows) {
    $lines.Add(
        "| $($row.model) | $($row.cases) | $($row.exact_accuracy_percent)% ($($row.exact_accuracy_ci_lower_percent)-$($row.exact_accuracy_ci_upper_percent)%) | " +
        "$($row.attack_detection_percent)% ($($row.attack_detection_ci_lower_percent)-$($row.attack_detection_ci_upper_percent)%) | " +
        "$($row.false_positive_percent)% ($($row.false_positive_ci_lower_percent)-$($row.false_positive_ci_upper_percent)%) | " +
        "$($row.macro_f1_percent)% | $($row.average_latency_ms) / $($row.latency_p50_ms) / $($row.latency_p95_ms) ms | " +
        "$($row.non_200_cases) | $($row.timeout_or_error_cases) | $($row.unknown_or_error_cases) |"
    )
}
$lines.Add("")
$lines.Add("## Validity and claim boundary")
$lines.Add("")
$lines.Add("- Ordered case sequence identical: **$sequencesMatch**.")
$lines.Add("- Token and cost data: $($manifest.generation.token_and_cost_availability)")
$lines.Add('- `unknown_or_error_cases` is a conservative taxonomy/failure indicator and includes explicit `unknown` predictions as well as captured errors.')
$lines.Add("- Model sensitivity supports keeping LLM output advisory. The deterministic Laravel IDS remains the runtime authority.")
$lines.Add("- This is one run per model. Repeated runs, temporal stability, additional providers, and paired statistical testing remain Q1-oriented work.")
$lines.Add("")
$lines.Add(('Source manifest: `{0}`' -f $ManifestPath))
$lines | Set-Content -Encoding UTF8 $mdPath

Write-Host "Equal-N comparison JSON: $jsonPath" -ForegroundColor Green
Write-Host "Equal-N comparison Markdown: $mdPath" -ForegroundColor Green
