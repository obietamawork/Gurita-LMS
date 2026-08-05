<#
.SYNOPSIS
    Execute OWASP Top 10:2025 A10 exceptional-condition IDS experiments.

.DESCRIPTION
    Runs deterministic fault-injection tests for provider HTTP failure, provider
    timeout, malformed AI output, disabled LLM triage, Redis/rate-limiter loss,
    IDS database loss, and partial security-event persistence.
#>

param(
    [string]$OutputDir = "docs/evidence/exceptional-conditions"
)

$ErrorActionPreference = "Stop"
if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$containerJunit = "storage/logs/ids-exceptional-conditions-$timestamp.xml"
$hostJunit = "backend/$containerJunit"

docker compose exec -T backend php artisan test `
    tests/Unit/ExceptionalConditionSecurityTest.php `
    tests/Feature/Security/IdsExceptionalConditionTest.php `
    --log-junit $containerJunit

if ($LASTEXITCODE -ne 0) {
    throw "Exceptional-condition tests failed."
}
if (-not (Test-Path $hostJunit)) {
    throw "JUnit evidence was not produced: $hostJunit"
}

[xml]$junit = Get-Content -Raw $hostJunit
$cases = New-Object System.Collections.Generic.List[object]
foreach ($suite in @($junit.testsuites.testsuite)) {
    foreach ($case in @($suite.testcase)) {
        $status = if ($case.failure) { "failed" } elseif ($case.error) { "error" } elseif ($case.skipped) { "skipped" } else { "passed" }
        $cases.Add([pscustomobject]@{
            class = [string]$case.class
            name = [string]$case.name
            status = $status
            time_seconds = [double]$case.time
        })
    }
}

$jsonPath = Join-Path $OutputDir "ids-exceptional-conditions_$timestamp.json"
$mdPath = Join-Path $OutputDir "ids-exceptional-conditions_$timestamp.md"
$junitPath = Join-Path $OutputDir "ids-exceptional-conditions_$timestamp.junit.xml"
Copy-Item $hostJunit $junitPath -Force

$artifact = [pscustomobject]@{
    generated_at = (Get-Date).ToString("o")
    standard_mapping = "OWASP Top 10:2025 A10 Mishandling of Exceptional Conditions; OWASP ASVS 5.0.0 V16.3.4, V16.5.1, V16.5.2, V16.5.3"
    methodology = "Deterministic framework-level fault injection. External infrastructure is mocked to make failure timing and expected behavior reproducible."
    hypotheses = @(
        "Provider HTTP errors, timeouts, malformed output, and disabled LLM triage return deterministic decision support.",
        "Rate-limiter storage failure denies the protected request closed with a generic 503.",
        "IDS database failure returns a generic 503 without exposing internal details.",
        "Security-event persistence failure writes only a hashed emergency record to fallback cache."
    )
    total = $cases.Count
    passed = @($cases | Where-Object { $_.status -eq "passed" }).Count
    failed = @($cases | Where-Object { $_.status -ne "passed" }).Count
    cases = $cases
    junit = $junitPath
}
$artifact | ConvertTo-Json -Depth 10 | Set-Content -Encoding UTF8 $jsonPath

$md = New-Object System.Collections.Generic.List[string]
$md.Add("# IDS Exceptional-Condition Experiment") | Out-Null
$md.Add("") | Out-Null
$md.Add("This package tests failure behavior; it does not claim infrastructure-level chaos coverage.") | Out-Null
$md.Add("") | Out-Null
$md.Add("- Standard mapping: $($artifact.standard_mapping)") | Out-Null
$md.Add("- Result: $($artifact.passed)/$($artifact.total) passed") | Out-Null
$md.Add(('- JUnit: `{0}`' -f (Split-Path $junitPath -Leaf))) | Out-Null
$md.Add("") | Out-Null
$md.Add("| Experiment | Result | Seconds |") | Out-Null
$md.Add("| --- | --- | ---: |") | Out-Null
foreach ($case in $cases) {
    $md.Add("| $($case.name) | $($case.status) | $($case.time_seconds) |") | Out-Null
}
$md | Set-Content -Encoding UTF8 $mdPath

Write-Host "Exceptional-condition JSON: $jsonPath" -ForegroundColor Green
Write-Host "Exceptional-condition Markdown: $mdPath" -ForegroundColor Green
Write-Host "Exceptional-condition JUnit: $junitPath" -ForegroundColor Green
