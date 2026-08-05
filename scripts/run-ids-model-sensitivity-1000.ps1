<#
.SYNOPSIS
    Run the two comparison IDS LLMs over the same 1,000 classification cases.

.DESCRIPTION
    Recreates the AI service with each explicit model, clears model-response
    cache, runs the deterministic 100-cases-per-class batch corpus, analyzes the
    raw result, and restores the configured baseline model in a finally block.
    A previously completed equal-N run can be supplied through
    ExistingRunDirectories when resuming after a wrapper-only failure.
#>

param(
    [string[]]$Models = @("xiaomi/mimo-v2.5", "qwen/qwen3.7-flash"),
    [string]$BaselineModel = "deepseek/deepseek-v4-flash",
    [int]$SamplesPerClass = 100,
    [int]$BatchSize = 10,
    [int]$DelayMs = 6500,
    [int]$TimeoutSec = 180,
    [int]$MaxRetries = 3,
    [int]$RetryAfterSec = 20,
    [string]$OutputRoot = "docs/evidence/model-sensitivity",
    [string[]]$ExistingRunDirectories = @()
)

$ErrorActionPreference = "Stop"
$originalModel = $env:DEFAULT_MODEL
$originalResearchMode = $env:IDS_RESEARCH_MODE
$runs = New-Object System.Collections.Generic.List[object]

function Get-ModelSlug {
    param([string]$Model)
    return ($Model.ToLowerInvariant() -replace '[^a-z0-9._-]+', '-').Trim('-')
}

function Get-LatestFile {
    param([string]$Directory, [string]$Filter)
    return Get-ChildItem -Path $Directory -Filter $Filter |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1
}

foreach ($existingDirectory in $ExistingRunDirectories) {
    $existingRaw = Get-LatestFile -Directory $existingDirectory -Filter "llm-classification-batch-raw_*.json"
    $existingSummary = Get-LatestFile -Directory $existingDirectory -Filter "llm-classification-summary_*.json"
    if (-not $existingRaw -or -not $existingSummary) {
        throw "Existing run directory is missing raw or analyzed evidence: $existingDirectory"
    }

    $existingRawCases = @((Get-Content -Raw $existingRaw.FullName | ConvertFrom-Json) | ForEach-Object { $_ })
    $existingData = Get-Content -Raw $existingSummary.FullName | ConvertFrom-Json
    if (
        $existingRawCases.Count -ne ($SamplesPerClass * 10) -or
        [int]$existingData.metrics.total_cases -ne ($SamplesPerClass * 10)
    ) {
        throw "Existing run is not equal-N evidence: $existingDirectory"
    }
    $existingValidationFailures = @(
        $existingRawCases | Where-Object { [int]$_.http_status -in @(400, 403, 422) }
    ).Count
    if ($existingValidationFailures -gt 0) {
        throw "Existing run contains $existingValidationFailures request-validation failures: $existingDirectory"
    }

    $runs.Add([pscustomobject]@{
        model = [string]$existingData.model
        cases = [int]$existingData.metrics.total_cases
        exact_label_accuracy = [double]$existingData.metrics.exact_label_accuracy
        attack_detection_rate = [double]$existingData.metrics.attack_detection_rate
        false_positive_rate = [double]$existingData.metrics.false_positive_rate
        macro_f1 = [double]$existingData.metrics.macro_f1
        timeout_or_error_cases = [int]$existingData.metrics.timeout_or_error_cases
        raw_evidence = $existingRaw.FullName
        summary_evidence = $existingSummary.FullName
    })
}

try {
    foreach ($model in $Models) {
        $slug = Get-ModelSlug -Model $model
        $outputDir = Join-Path $OutputRoot "$slug-1000"
        if (-not (Test-Path $outputDir)) {
            New-Item -ItemType Directory -Path $outputDir -Force | Out-Null
        }

        Write-Host "[MODEL] Recreating AI service with $model" -ForegroundColor Cyan
        $env:DEFAULT_MODEL = $model
        $env:IDS_RESEARCH_MODE = "true"
        docker compose up -d --force-recreate --no-deps ai-service | Out-Host

        $modelCheck = docker compose exec -T ai-service python -c "from app.config import settings; print(settings.DEFAULT_MODEL)" | Out-String
        if ($modelCheck.Trim() -ne $model) {
            throw "AI service model mismatch. Expected '$model', got '$($modelCheck.Trim())'."
        }
        $researchModeCheck = docker compose exec -T ai-service python -c "from app.config import settings; print(str(settings.IDS_RESEARCH_MODE).lower())" | Out-String
        if ($researchModeCheck.Trim() -ne "true") {
            throw "AI service research-mode isolation is not active for $model."
        }

        $cacheDeleteCount = docker compose exec -T ai-service python -c "import redis; from app.config import settings; client=redis.Redis(host=settings.REDIS_HOST, port=settings.REDIS_PORT, password=settings.REDIS_PASSWORD, decode_responses=True); keys=list(client.scan_iter('lms_ai:study_help:*')); print(client.delete(*keys) if keys else 0)" | Out-String
        if ($LASTEXITCODE -ne 0 -or $cacheDeleteCount.Trim() -notmatch '^\d+$') {
            throw "AI response-cache isolation failed for $model."
        }
        Write-Host "[CACHE] Removed $($cacheDeleteCount.Trim()) prior study-help responses." -ForegroundColor DarkGray
        docker compose exec -T backend php artisan cache:clear | Out-Null

        & "$PSScriptRoot/llm-log-classification-batch.ps1" `
            -OutputDir $outputDir `
            -SamplesPerClass $SamplesPerClass `
            -BatchSize $BatchSize `
            -TimeoutSec $TimeoutSec `
            -DelayMs $DelayMs `
            -MaxRetries $MaxRetries `
            -RetryAfterSec $RetryAfterSec

        $raw = Get-LatestFile -Directory $outputDir -Filter "llm-classification-batch-raw_*.json"
        if (-not $raw) {
            throw "No raw model result produced for $model."
        }
        $rawCases = @((Get-Content -Raw $raw.FullName | ConvertFrom-Json) | ForEach-Object { $_ })
        $requestValidationFailures = @(
            $rawCases | Where-Object { [int]$_.http_status -in @(400, 403, 422) }
        ).Count
        if ($requestValidationFailures -gt 0) {
            throw "Invalid experiment: $requestValidationFailures cases failed request validation for $model."
        }

        & "$PSScriptRoot/llm-log-classification.ps1" `
            -OutputDir $outputDir `
            -AnalyzeOnlyRawResultPath $raw.FullName

        $summary = Get-LatestFile -Directory $outputDir -Filter "llm-classification-summary_*.json"
        if (-not $summary) {
            throw "No analyzed summary produced for $model."
        }

        $data = Get-Content -Raw $summary.FullName | ConvertFrom-Json
        if ([int]$data.metrics.total_cases -ne ($SamplesPerClass * 10)) {
            throw "Unexpected sample count for ${model}: $($data.metrics.total_cases)."
        }

        $runs.Add([pscustomobject]@{
            model = $model
            cases = [int]$data.metrics.total_cases
            exact_label_accuracy = [double]$data.metrics.exact_label_accuracy
            attack_detection_rate = [double]$data.metrics.attack_detection_rate
            false_positive_rate = [double]$data.metrics.false_positive_rate
            macro_f1 = [double]$data.metrics.macro_f1
            timeout_or_error_cases = [int]$data.metrics.timeout_or_error_cases
            raw_evidence = $raw.FullName
            summary_evidence = $summary.FullName
        })
    }
}
finally {
    $env:DEFAULT_MODEL = $BaselineModel
    $env:IDS_RESEARCH_MODE = "false"
    Write-Host "[MODEL] Restoring baseline AI model $BaselineModel" -ForegroundColor Yellow
    docker compose up -d --force-recreate --no-deps ai-service | Out-Host

    if ($null -eq $originalModel) {
        Remove-Item Env:DEFAULT_MODEL -ErrorAction SilentlyContinue
    } else {
        $env:DEFAULT_MODEL = $originalModel
    }
    if ($null -eq $originalResearchMode) {
        Remove-Item Env:IDS_RESEARCH_MODE -ErrorAction SilentlyContinue
    } else {
        $env:IDS_RESEARCH_MODE = $originalResearchMode
    }
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$manifestPath = Join-Path $OutputRoot "model-sensitivity-1000-manifest_$timestamp.json"
[pscustomobject]@{
    generated_at = (Get-Date).ToString("o")
    methodology = "Both comparison models were run on the same deterministic 1,000-case corpus: 100 cases for each of 10 labels, deterministic prompt-bounded batches (maximum 10 cases and 3,900 prompt characters), identical taxonomy prompt, explicit cache clearing between models."
    samples_per_class = $SamplesPerClass
    maximum_batch_size = $BatchSize
    maximum_prompt_characters = 3900
    generation = [pscustomobject]@{
        endpoint = "/api/v1/ai/study-help"
        temperature = 0.4
        max_tokens = 700
        timeout_seconds = $TimeoutSec
        max_retries = $MaxRetries
        retry_after_seconds = $RetryAfterSec
        token_and_cost_availability = "Provider response usage/cost is not exposed by the current AI service; report as unavailable rather than zero."
    }
    baseline_model_restored = $BaselineModel
    runs = $runs
} | ConvertTo-Json -Depth 12 | Set-Content -Encoding UTF8 $manifestPath

Write-Host "Model-sensitivity manifest: $manifestPath" -ForegroundColor Green
