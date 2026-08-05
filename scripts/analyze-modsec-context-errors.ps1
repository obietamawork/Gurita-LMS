<#
.SYNOPSIS
    Analyze false positives and false negatives for the context-matched
    ModSec-AdvLearn validation using the production SecurityService rules.

.DESCRIPTION
    This is an offline error analysis over the same selected public-dataset
    cases. It does not replace backend-injection metrics; it explains which
    threat families and samples account for errors in the backend result.
#>

param(
    [string]$DatasetDir = "external-datasets/modsec-advlearn/data/dataset",
    [string]$OutputDir = "docs/evidence/external-validation/modsec-advlearn-context-matched",
    [int]$SamplesPerSet = 500,
    [string]$AdversarialFile = "adv_test_ms_pl4_rs20_100rounds.json"
)

$ErrorActionPreference = "Stop"

function Get-WilsonInterval {
    param([int]$Successes, [int]$Total)

    if ($Total -le 0) {
        return [ordered]@{ successes = $Successes; total = $Total; rate_percent = 0; lower_percent = 0; upper_percent = 0; method = "wilson" }
    }

    $z = [double]1.959963984540054
    $n = [double]$Total
    $phat = [double]$Successes / $n
    $z2 = $z * $z
    $denominator = 1 + ($z2 / $n)
    $center = ($phat + ($z2 / (2 * $n))) / $denominator
    $margin = ($z * [math]::Sqrt((($phat * (1 - $phat)) / $n) + ($z2 / (4 * $n * $n)))) / $denominator

    return [ordered]@{
        successes = $Successes
        total = $Total
        rate_percent = [math]::Round($phat * 100, 2)
        lower_percent = [math]::Round([math]::Max(0.0, $center - $margin) * 100, 2)
        upper_percent = [math]::Round([math]::Min(1.0, $center + $margin) * 100, 2)
        method = "wilson"
    }
}

$setDefinitions = @(
    @{ name = "legitimate_test"; file = "legitimate_test.json"; ground_truth = "normal" },
    @{ name = "malicious_test"; file = "malicious_test.json"; ground_truth = "attack" },
    @{ name = "adversarial_test"; file = $AdversarialFile; ground_truth = "attack" }
)

$cases = New-Object System.Collections.Generic.List[object]
foreach ($definition in $setDefinitions) {
    $path = Join-Path $DatasetDir $definition.file
    if (-not (Test-Path $path)) {
        throw "Dataset file not found: $path"
    }

    $rows = @((Get-Content -Raw $path | ConvertFrom-Json) | Select-Object -First $SamplesPerSet)
    for ($index = 0; $index -lt $rows.Count; $index++) {
        $cases.Add([ordered]@{
            id = "$($definition.name):$index"
            set_name = $definition.name
            ground_truth = $definition.ground_truth
            payload = [string]$rows[$index]
        }) | Out-Null
    }
}

$phpCode = @'
require 'vendor/autoload.php';
$app = require 'bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$service = $app->make(App\Services\SecurityService::class);
$cases = json_decode(stream_get_contents(STDIN), true);
$results = [];
foreach ($cases as $case) {
    $query = $case['ground_truth'] === 'normal'
        ? $case['payload']
        : 'q=' . $case['payload'];
    parse_str($query, $parameters);
    $results[] = [
        'id' => $case['id'],
        'set_name' => $case['set_name'],
        'ground_truth' => $case['ground_truth'],
        'payload_hash' => substr(hash('sha256', $case['payload']), 0, 16),
        'threats' => $service->detectSuspiciousInput(json_encode($parameters)),
    ];
}
echo json_encode($results);
'@

$caseJson = $cases | ConvertTo-Json -Depth 5 -Compress
$rawAnalysis = $caseJson | docker compose exec -T backend php -r $phpCode | Out-String
if ($LASTEXITCODE -ne 0) {
    throw "SecurityService analysis failed with exit code $LASTEXITCODE"
}

$parsedAnalysis = $rawAnalysis | ConvertFrom-Json
# Windows PowerShell can emit a top-level JSON array as one pipeline object.
# Enumerate it explicitly so filtering operates on cases rather than the array.
$analysisRows = @(
    foreach ($row in $parsedAnalysis) {
        $row
    }
)
$normalRows = @($analysisRows | Where-Object ground_truth -eq "normal")
$attackRows = @($analysisRows | Where-Object ground_truth -eq "attack")
$falsePositiveRows = @($normalRows | Where-Object { @($_.threats).Count -gt 0 })
$detectedAttackRows = @($attackRows | Where-Object { @($_.threats) -contains "sql_injection" })
$falseNegativeRows = @($attackRows | Where-Object { @($_.threats) -notcontains "sql_injection" })

$falsePositiveThreatCounts = @(
    $falsePositiveRows |
        ForEach-Object { @($_.threats) } |
        Group-Object |
        Sort-Object Count -Descending |
        ForEach-Object { [ordered]@{ threat = $_.Name; samples = $_.Count } }
)

$perSet = @(
    foreach ($definition in $setDefinitions) {
        $rows = @($analysisRows | Where-Object set_name -eq $definition.name)
        if ($definition.ground_truth -eq "normal") {
            $flagged = @($rows | Where-Object { @($_.threats).Count -gt 0 }).Count
            [ordered]@{
                set_name = $definition.name
                ground_truth = "normal"
                samples = $rows.Count
                false_positives = $flagged
                false_positive_ci_95 = Get-WilsonInterval -Successes $flagged -Total $rows.Count
            }
        } else {
            $detected = @($rows | Where-Object { @($_.threats) -contains "sql_injection" }).Count
            [ordered]@{
                set_name = $definition.name
                ground_truth = "attack"
                samples = $rows.Count
                detected = $detected
                false_negatives = $rows.Count - $detected
                detection_ci_95 = Get-WilsonInterval -Successes $detected -Total $rows.Count
            }
        }
    }
)

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$latestBackendResult = Get-ChildItem $OutputDir -Filter "modsec-advlearn-backend_*.json" |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$jsonPath = Join-Path $OutputDir "modsec-context-error-analysis_$timestamp.json"
$markdownPath = Join-Path $OutputDir "modsec-context-error-analysis_$timestamp.md"

$result = [ordered]@{
    generated_at = (Get-Date).ToString("s")
    script = "scripts/analyze-modsec-context-errors.ps1"
    analysis_type = "offline_error_analysis_using_production_security_service"
    backend_result = if ($latestBackendResult) { $latestBackendResult.FullName } else { $null }
    samples = $analysisRows.Count
    attack_samples = $attackRows.Count
    detected_attacks = $detectedAttackRows.Count
    false_negatives = $falseNegativeRows.Count
    attack_detection_ci_95 = Get-WilsonInterval -Successes $detectedAttackRows.Count -Total $attackRows.Count
    normal_samples = $normalRows.Count
    false_positives = $falsePositiveRows.Count
    false_positive_ci_95 = Get-WilsonInterval -Successes $falsePositiveRows.Count -Total $normalRows.Count
    false_positive_threat_counts = $falsePositiveThreatCounts
    per_set = $perSet
    false_positive_sample_hashes = @($falsePositiveRows | Select-Object -First 50 id, payload_hash, threats)
    false_negative_sample_hashes = @($falseNegativeRows | Select-Object -First 100 id, payload_hash, threats)
    claim_boundary = @(
        "This offline analysis explains rule-level errors; the linked backend-injection artifact remains the primary external-validation result.",
        "Sample hashes are retained instead of payload text so the analysis can be joined to the public dataset without duplicating raw traffic in the report."
    )
}

$result | ConvertTo-Json -Depth 12 | Set-Content -Path $jsonPath -Encoding UTF8

$fpThreatTable = if ($falsePositiveThreatCounts.Count -gt 0) {
    ($falsePositiveThreatCounts | ForEach-Object { "| $($_.threat) | $($_.samples) |" }) -join [Environment]::NewLine
} else {
    "| none | 0 |"
}

$markdown = @"
# ModSec-AdvLearn Context-Matched Error Analysis

Generated: $($result.generated_at)

## Summary

| Metric | Result |
| --- | ---: |
| Attack samples | $($attackRows.Count) |
| Detected SQLi attacks | $($detectedAttackRows.Count) |
| False negatives | $($falseNegativeRows.Count) |
| Attack detection | $($result.attack_detection_ci_95.rate_percent)% |
| Attack detection Wilson 95% CI | $($result.attack_detection_ci_95.lower_percent)%-$($result.attack_detection_ci_95.upper_percent)% |
| Normal samples | $($normalRows.Count) |
| False positives | $($falsePositiveRows.Count) |
| False-positive rate | $($result.false_positive_ci_95.rate_percent)% |
| FPR Wilson 95% CI | $($result.false_positive_ci_95.lower_percent)%-$($result.false_positive_ci_95.upper_percent)% |

## False-Positive Threat Families

| Threat family | Flagged samples |
| --- | ---: |
$fpThreatTable

## Interpretation

This analysis calls the production ``SecurityService`` over the same selected query-parameter cases. It explains rule-level errors but does not replace the real backend-injection result linked in the JSON artifact.

The context-matched protocol must be compared with the legacy profile-name mapping. Any reduction in FPR is evidence that request-field semantics materially affect IDS evaluation.
"@

$markdown | Set-Content -Path $markdownPath -Encoding UTF8

Write-Host "JSON: $jsonPath"
Write-Host "Markdown: $markdownPath"
