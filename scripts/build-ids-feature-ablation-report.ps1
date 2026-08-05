<#
.SYNOPSIS
    Consolidate the latest valid implementation-level IDS ablation variants.
#>

param(
    [string]$EvidenceDir = "docs/evidence/ablation-study/implementation-level"
)

$ErrorActionPreference = "Stop"
$required = @("no_ids", "deterministic_no_dedup", "deterministic_dedup")
$selected = @{}

$manifests = Get-ChildItem $EvidenceDir -Filter "ids-feature-ablation_*.json" |
    Sort-Object LastWriteTime -Descending

foreach ($file in $manifests) {
    $manifest = Get-Content -Raw $file.FullName | ConvertFrom-Json
    foreach ($row in @($manifest.variants)) {
        if (-not $selected.ContainsKey([string]$row.variant)) {
            $selected[[string]$row.variant] = [pscustomobject]@{
                row = $row
                manifest = $file.FullName
                generated_at = $manifest.timestamp
            }
        }
    }
}

$missing = @($required | Where-Object { -not $selected.ContainsKey($_) })
if ($missing.Count -gt 0) {
    throw "Missing ablation variants: $($missing -join ', ')."
}

$rows = @($required | ForEach-Object { $selected[$_].row })
$control = $selected["no_ids"].row
$raw = $selected["deterministic_no_dedup"].row
$dedup = $selected["deterministic_dedup"].row

$effects = [pscustomobject]@{
    deterministic_detection_gain_vs_control_percentage_points = [math]::Round(
        [double]$raw.detection_rate_percent - [double]$control.detection_rate_percent,
        2
    )
    dedup_detection_change_vs_raw_percentage_points = [math]::Round(
        [double]$dedup.detection_rate_percent - [double]$raw.detection_rate_percent,
        2
    )
    dedup_false_positive_change_vs_raw_percentage_points = [math]::Round(
        [double]$dedup.false_positive_rate_percent - [double]$raw.false_positive_rate_percent,
        2
    )
    dedup_stored_row_reduction_percent = if ([double]$raw.stored_alert_rows -gt 0) {
        [math]::Round((1 - ([double]$dedup.stored_alert_rows / [double]$raw.stored_alert_rows)) * 100, 2)
    } else { 0 }
    dedup_compression_ratio = [double]$dedup.dedup_compression_ratio
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$jsonPath = Join-Path $EvidenceDir "ids-feature-ablation-final_$timestamp.json"
$csvPath = Join-Path $EvidenceDir "ids-feature-ablation-final_$timestamp.csv"
$mdPath = Join-Path $EvidenceDir "ids-feature-ablation-final_$timestamp.md"

[pscustomobject]@{
    generated_at = (Get-Date).ToString("o")
    methodology = "Latest valid row per implementation-level feature variant. All rows use seed 20260729, 450 attack cases, and 100 normal cases. The no-IDS control was rerun after the framework-level login-throttle logger was routed through the same production SecurityService toggle."
    variants = $rows
    effects = $effects
    source_manifests = @($required | ForEach-Object { $selected[$_].manifest } | Select-Object -Unique)
    limitations = @(
        "This is a single fixed-seed run per variant; repeated-run variance is still required for stronger causal inference.",
        "Aggregate alert-occurrence comparison is used; request-level paired predictions are not persisted by the backend harness.",
        "LLM triage quality is evaluated separately in the equal-N model-sensitivity experiment because it is advisory, not synchronous blocking."
    )
} | ConvertTo-Json -Depth 20 | Set-Content -Encoding UTF8 $jsonPath
$rows | Export-Csv -NoTypeInformation -Encoding UTF8 $csvPath

$md = New-Object System.Collections.Generic.List[string]
$md.Add("# Implementation-Level IDS Feature Ablation") | Out-Null
$md.Add("") | Out-Null
$md.Add("All variants use the same dataset selection, sample counts, order logic, and seed. Research toggles are ignored outside local/testing environments.") | Out-Null
$md.Add("") | Out-Null
$md.Add("| Variant | Detection | FPR | Alert occurrences | Stored rows | Compression | Seconds |") | Out-Null
$md.Add("| --- | ---: | ---: | ---: | ---: | ---: | ---: |") | Out-Null
foreach ($row in $rows) {
    $md.Add("| $($row.variant) | $($row.detection_rate_percent)% | $($row.false_positive_rate_percent)% | $($row.alert_occurrences) | $($row.stored_alert_rows) | $($row.dedup_compression_ratio)x | $($row.elapsed_seconds) |") | Out-Null
}
$md.Add("") | Out-Null
$md.Add("## Effect sizes") | Out-Null
$md.Add("") | Out-Null
$md.Add("- Deterministic detection gain over control: $($effects.deterministic_detection_gain_vs_control_percentage_points) percentage points.") | Out-Null
$md.Add("- Detection change after deduplication: $($effects.dedup_detection_change_vs_raw_percentage_points) percentage points.") | Out-Null
$md.Add("- Stored-row reduction from deduplication: $($effects.dedup_stored_row_reduction_percent)%.") | Out-Null
$md.Add("- Deduplication compression ratio: $($effects.dedup_compression_ratio)x.") | Out-Null
$md | Set-Content -Encoding UTF8 $mdPath

Write-Host "Final ablation JSON: $jsonPath" -ForegroundColor Green
Write-Host "Final ablation CSV: $csvPath" -ForegroundColor Green
Write-Host "Final ablation Markdown: $mdPath" -ForegroundColor Green
