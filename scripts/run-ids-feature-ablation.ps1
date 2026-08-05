<#
.SYNOPSIS
    Run implementation-level IDS ablation against the real Laravel backend.

.DESCRIPTION
    Recreates only the backend service with research switches that are accepted
    in local/testing environments, then runs every variant with the same dataset,
    sample counts, and PowerShell random seed. The production-safe configuration
    is restored in a finally block.

.OUTPUTS
    docs/evidence/ablation-study/implementation-level/ids-feature-ablation_*.json
    docs/evidence/ablation-study/implementation-level/ids-feature-ablation_*.csv
    Per-variant raw backend evidence under the same directory.
#>

param(
    [int]$PerAttackScenario = 50,
    [int]$NormalRequests = 100,
    [int]$RandomSeed = 20260729,
    [int]$DelayMs = 0,
    [string]$OutputDir = "docs/evidence/ablation-study/implementation-level",
    [string[]]$VariantNames = @()
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$variants = @(
    [pscustomobject]@{
        name = "no_ids"
        detection = "false"
        deduplication = "true"
        llm_triage = "false"
        interpretation = "Research control: threat detection and alert creation disabled."
    },
    [pscustomobject]@{
        name = "deterministic_no_dedup"
        detection = "true"
        deduplication = "false"
        llm_triage = "false"
        interpretation = "Deterministic detection active; each alert occurrence is stored separately."
    },
    [pscustomobject]@{
        name = "deterministic_dedup"
        detection = "true"
        deduplication = "true"
        llm_triage = "false"
        interpretation = "Deterministic detection plus alert-flood deduplication."
    }
)

if ($VariantNames.Count -gt 0) {
    $variants = @($variants | Where-Object { $VariantNames -contains $_.name })
    if ($variants.Count -eq 0) {
        throw "No known ablation variants selected: $($VariantNames -join ', ')."
    }
}

function Read-LatestResult {
    param([string]$Directory)

    return Get-ChildItem -Path $Directory -Filter "backend-massive-results_*.json" |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1
}

function Read-IdsStorageSnapshot {
    $raw = docker compose exec -T backend php artisan research:ids-counts | Out-String
    $start = $raw.IndexOf("{")
    $end = $raw.LastIndexOf("}")
    if ($start -lt 0 -or $end -le $start) {
        throw "IDS storage snapshot did not contain JSON."
    }

    return $raw.Substring($start, $end - $start + 1) | ConvertFrom-Json
}

$rows = New-Object System.Collections.Generic.List[object]
$original = @{
    IDS_RESEARCH_ABLATION_ENABLED = $env:IDS_RESEARCH_ABLATION_ENABLED
    IDS_RESEARCH_DETECTION_ENABLED = $env:IDS_RESEARCH_DETECTION_ENABLED
    IDS_RESEARCH_DEDUP_ENABLED = $env:IDS_RESEARCH_DEDUP_ENABLED
    IDS_RESEARCH_LLM_TRIAGE_ENABLED = $env:IDS_RESEARCH_LLM_TRIAGE_ENABLED
}

try {
    $env:IDS_RESEARCH_ABLATION_ENABLED = "true"

    foreach ($variant in $variants) {
        $env:IDS_RESEARCH_DETECTION_ENABLED = $variant.detection
        $env:IDS_RESEARCH_DEDUP_ENABLED = $variant.deduplication
        $env:IDS_RESEARCH_LLM_TRIAGE_ENABLED = $variant.llm_triage

        Write-Host "[ABLATION] Recreating backend for $($variant.name)" -ForegroundColor Cyan
        docker compose up -d --force-recreate --no-deps backend | Out-Host
        docker compose exec -T backend php artisan config:clear | Out-Null

        $variantDir = Join-Path $OutputDir $variant.name
        if (-not (Test-Path $variantDir)) {
            New-Item -ItemType Directory -Path $variantDir -Force | Out-Null
        }

        & "$PSScriptRoot/ids-massive-backend-comparison.ps1" `
            -OutputDir $variantDir `
            -PerAttackScenario $PerAttackScenario `
            -NormalRequests $NormalRequests `
            -RandomSeed $RandomSeed `
            -ResearchVariant $variant.name `
            -DelayMs $DelayMs `
            -IsolationResetEvery 25 `
            -FullReset `
            -SkipAiInsight

        if ($LASTEXITCODE -ne 0) {
            throw "Backend comparison failed for $($variant.name)."
        }

        $resultFile = Read-LatestResult -Directory $variantDir
        if (-not $resultFile) {
            throw "No backend result produced for $($variant.name)."
        }

        $result = Get-Content -Raw $resultFile.FullName | ConvertFrom-Json
        $storage = Read-IdsStorageSnapshot
        $rows.Add([pscustomobject]@{
            variant = $variant.name
            random_seed = $RandomSeed
            attack_cases = [int]$result.total_attack_requests
            normal_cases = [int]$result.total_normal_requests
            detection_rate_percent = [double]$result.backend_ids_injection.detection_rate
            false_positive_rate_percent = [double]$result.backend_ids_injection.false_positive_rate
            detected_attacks = [int]$result.backend_ids_injection.detected_attacks
            false_positives = [int]$result.backend_ids_injection.false_positives
            stored_alert_rows = [int]$storage.row_count
            alert_occurrences = [int]$storage.total
            dedup_compression_ratio = [double]$storage.dedup_compression_ratio
            elapsed_seconds = [double]$result.backend_ids_injection.elapsed_seconds
            feature_toggles = $result.feature_toggles
            interpretation = $variant.interpretation
            raw_evidence = $resultFile.FullName
        })
    }
}
finally {
    $env:IDS_RESEARCH_ABLATION_ENABLED = "false"
    $env:IDS_RESEARCH_DETECTION_ENABLED = "true"
    $env:IDS_RESEARCH_DEDUP_ENABLED = "true"
    $env:IDS_RESEARCH_LLM_TRIAGE_ENABLED = "true"
    Write-Host "[ABLATION] Restoring production-safe IDS defaults" -ForegroundColor Yellow
    docker compose up -d --force-recreate --no-deps backend | Out-Host
    docker compose exec -T backend php artisan config:clear | Out-Null

    foreach ($key in $original.Keys) {
        if ($null -eq $original[$key]) {
            Remove-Item -Path "Env:$key" -ErrorAction SilentlyContinue
        } else {
            Set-Item -Path "Env:$key" -Value $original[$key]
        }
    }
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$jsonPath = Join-Path $OutputDir "ids-feature-ablation_$timestamp.json"
$csvPath = Join-Path $OutputDir "ids-feature-ablation_$timestamp.csv"

$artifact = [pscustomobject]@{
    timestamp = (Get-Date).ToString("o")
    methodology = "Implementation-level ablation against the real Laravel backend. All variants use the same dataset path, sample counts, and PowerShell random seed. Research switches are ignored outside local/testing environments."
    random_seed = $RandomSeed
    per_attack_scenario = $PerAttackScenario
    normal_requests = $NormalRequests
    variants = $rows
    production_defaults_restored = $true
}

$artifact | ConvertTo-Json -Depth 20 | Set-Content -Encoding UTF8 $jsonPath
$rows | Export-Csv -NoTypeInformation -Encoding UTF8 $csvPath

Write-Host "Ablation JSON: $jsonPath" -ForegroundColor Green
Write-Host "Ablation CSV:  $csvPath" -ForegroundColor Green
