<#
.SYNOPSIS
    Build a full OWASP ASVS 5.0.0 traceability inventory for Gurita LMS.

.DESCRIPTION
    Imports the checksum-pinned official OWASP CSV. Every requirement is emitted.
    Requirements with inspected Gurita evidence receive an explicit status and
    links; all others remain "not_assessed" rather than being silently omitted.
#>

param(
    [string]$AsvsCsv = "external-datasets/owasp-asvs-5.0.0/OWASP_Application_Security_Verification_Standard_5.0.0_en.csv",
    [string]$OutputDir = "docs/evidence/asvs-5-traceability"
)

$ErrorActionPreference = "Stop"
$expectedSha256 = "6124DBA176DC563F66363A11AE0C47F9B86B8A4A84C66A793670BD196ED86CD5"

if (-not (Test-Path $AsvsCsv)) {
    throw "Official ASVS CSV not found: $AsvsCsv"
}

$actualSha256 = (Get-FileHash $AsvsCsv -Algorithm SHA256).Hash
if ($actualSha256 -ne $expectedSha256) {
    throw "ASVS CSV checksum mismatch. Expected $expectedSha256, got $actualSha256."
}

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

function New-Mapping {
    param(
        [string]$Status,
        [string]$Implementation,
        [string]$Verification,
        [string]$Evidence,
        [string]$Gap = ""
    )
    return [pscustomobject]@{
        status = $Status
        implementation = $Implementation
        verification = $Verification
        evidence = $Evidence
        gap = $Gap
    }
}

$mappings = @{
    "V1.2.1" = New-Mapping "partial" "React escapes text by default; stored Markdown renderers use skipHtml." "Frontend production build; stored-content renderer review." "frontend/src/pages/learning/LessonPage.tsx; frontend/src/pages/courses/CourseDetailPage.tsx" "No complete output-context audit."
    "V1.2.4" = New-Mapping "partial" "Laravel query builder and Eloquent are used for application queries." "Backend unit IDS tests and route smoke tests." "backend/app; backend/tests" "Raw-expression and query inventory is not yet exhaustively reviewed."
    "V1.2.5" = New-Mapping "partial" "SecurityService detects command-injection payloads and logs alerts." "SecurityServiceDetectionTest." "backend/app/Services/SecurityService.php; backend/tests/Unit/SecurityServiceDetectionTest.php" "Detection is not proof that every OS-call sink is parameterized."
    "V1.3.1" = New-Mapping "partial" "HTML-enabled fields pass through SecurityService sanitization; Markdown renderers reject raw HTML." "Frontend build and security service tests." "backend/app/Http/Middleware/SanitizeInput.php; frontend/src/pages/learning/LessonPage.tsx" "Sanitizer allowlist needs dedicated adversarial tests."
    "V1.3.6" = New-Mapping "partial" "SSRF indicators are detected by the IDS." "Massive backend and high-risk security evidence." "backend/app/Services/SecurityService.php; docs/evidence/high-risk-web-security" "An outbound-request allowlist is not proven for every HTTP client."
    "V1.5.1" = New-Mapping "not_applicable_pending_review" "No XML application interface is documented." "Architecture review only." "docs/SECURITY.md" "Confirm no XML parser is reachable through uploads or dependencies."
    "V2.1.1" = New-Mapping "partial" "Laravel request validation is present across API controllers." "Project verification and route tests." "backend/app/Http/Controllers; docs/PROJECT.md" "A centralized validation-rule inventory is missing."
    "V3.4.1" = New-Mapping "gap" "No HSTS header is defined in the current application security-header set." "Configuration inspection." "backend/config/security.php" "Add HSTS at the production TLS terminator and verify it end to end."
    "V3.4.2" = New-Mapping "implemented_unverified" "CORS origins are configured as an explicit environment allowlist." "Configuration inspection." "backend/config/security.php; backend/config/cors.php" "Add an origin allow/deny integration test."
    "V3.5.1" = New-Mapping "partial" "Authenticated API requests use bearer tokens and non-simple authorization headers." "Route authorization matrix." "backend/routes/api.php; backend/tests/Feature/Security/RouteAuthorizationMatrixTest.php" "Browser-origin and CSRF assumptions need deployment-level validation."
    "V4.2.1" = New-Mapping "not_assessed" "HTTP framing is delegated to Nginx/PHP-FPM." "No request-smuggling test exists." "backend/docker/nginx.conf" "Test proxy/backend parsing agreement."
    "V5.1.1" = New-Mapping "partial" "Permitted media types, sizes, and image rules are configured." "High-risk upload smoke test." "backend/config/security.php; scripts/ids-high-risk-web-security-smoke.ps1" "Document safe-download behavior for every upload feature."
    "V5.2.1" = New-Mapping "implemented_unverified" "Upload size is bounded in security configuration and validators." "High-risk upload smoke test." "backend/config/security.php; backend/app/Services/SecurityService.php" "Verify reverse-proxy and PHP body limits match."
    "V6.2.1" = New-Mapping "verified" "Password policy requires at least eight characters plus character classes." "Authentication tests and configuration inspection." "backend/config/security.php; backend/tests/Feature/Security" ""
    "V6.3.1" = New-Mapping "verified" "Login throttling, failed-login tracking, and account lockout are implemented." "Smoke test and security route tests." "backend/app/Http/Controllers/Api/Auth/AuthController.php; scripts/smoke-test.ps1" ""
    "V6.4.1" = New-Mapping "gap" "Seeded development credentials exist for local setup." "Seeder inspection." "backend/database/seeders" "Production onboarding must use expiring one-time activation secrets."
    "V6.5.1" = New-Mapping "gap" "TOTP is required for privileged roles." "2FA route and login tests." "backend/app/Http/Middleware/RequireTwoFactorSetup.php; backend/tests/Feature/Security/RequireTwoFactorSetupTest.php" "TOTP replay prevention within the same time step is not evidenced."
    "V6.6.1" = New-Mapping "not_applicable" "SMS/PSTN OTP is not offered; TOTP is used." "Authentication architecture inspection." "backend/config/security.php" ""
    "V7.1.1" = New-Mapping "partial" "Session lifetime and cookie controls are configured." "Configuration inspection." "backend/config/security.php; backend/config/session.php" "Absolute lifetime and documented re-authentication rationale need completion."
    "V7.2.1" = New-Mapping "implemented_unverified" "Sanctum validates API tokens on the backend." "Protected-route smoke and authorization matrix." "backend/routes/api.php; backend/tests/Feature/Security/RouteAuthorizationMatrixTest.php" "Add explicit expired/revoked-token tests."
    "V8.1.1" = New-Mapping "partial" "Role and resource authorization rules are represented in routes, middleware, and the security guide." "Route authorization matrix." "backend/routes/api.php; docs/SECURITY.md" "Complete resource-level policy documentation."
    "V8.2.1" = New-Mapping "verified" "Privileged function routes require authentication, role middleware, and 2FA setup." "RouteAuthorizationMatrixTest and RequireTwoFactorSetupTest." "backend/tests/Feature/Security/RouteAuthorizationMatrixTest.php; backend/tests/Feature/Security/RequireTwoFactorSetupTest.php" ""
    "V9.1.1" = New-Mapping "not_applicable" "The application uses opaque Sanctum personal access tokens, not self-contained JWT claims." "Authentication architecture inspection." "backend/config/sanctum.php" ""
    "V11.1.1" = New-Mapping "gap" "Secrets are environment supplied, but no full cryptographic-key lifecycle policy exists." "Documentation and configuration inspection." "docs/SECURITY.md; .env.example" "Create key inventory, ownership, rotation, expiry, and recovery policy."
    "V12.1.1" = New-Mapping "gap" "Local Docker exposes HTTP; production TLS policy is not validated in repository evidence." "Compose and proxy inspection." "docker-compose.yml" "Define and test TLS 1.2/1.3 at the deployment terminator."
    "V13.1.1" = New-Mapping "partial" "Docker Compose and deployment documentation identify internal/external service dependencies." "Architecture documentation inspection." "docker-compose.prod.yml; docs/DEPLOYMENT.md" "Create a formal communication-flow inventory."
    "V14.1.1" = New-Mapping "gap" "Some sensitive fields and log hashing rules are configured." "Configuration and logging review." "backend/config/security.php; backend/app/Services/SecurityService.php" "Create a complete data classification and retention inventory."
    "V15.1.1" = New-Mapping "verified" "Risk-based dependency release gates are documented." "Policy inspection plus dated remediation ledger." "docs/SECURITY.md; docs/evidence/supply-chain-modernization/supply-chain-remediation-ledger_20260729.md" ""
    "V15.1.2" = New-Mapping "verified" "CycloneDX inventories cover npm, Composer, and pinned Python dependencies from trusted registries." "SBOM generation and machine-readable inventory review." "docs/evidence/supply-chain-modernization/frontend-cyclonedx.json; docs/evidence/supply-chain-modernization/backend-cyclonedx.json; docs/evidence/supply-chain-modernization/ai-service-cyclonedx.json" ""
    "V15.2.1" = New-Mapping "partial" "Application dependencies were upgraded and audited; current application images have no known fixable vulnerability." "Composer, npm, Python, and Trivy 0.72.0 review." "docs/evidence/supply-chain-modernization" "One non-reachable React Router RSC advisory and current upstream infrastructure-image findings remain visible pending patched releases."
    "V16.1.1" = New-Mapping "partial" "Security/IDS logs, exports, checksums, and retention intent are documented." "IDS smoke tests and evidence exports." "docs/SECURITY.md; backend/app/Http/Controllers/Api/AuditorController.php" "Complete the layer-by-layer log inventory and access-control table."
    "V16.2.5" = New-Mapping "partial" "Input payloads are hashed for IDS logs and authentication secrets are skipped." "Security middleware and service tests." "backend/app/Http/Middleware/SanitizeInput.php; backend/app/Services/SecurityService.php" "Perform a field-by-field sensitive-log review."
    "V16.3.2" = New-Mapping "verified" "Unauthorized access attempts are logged as IDS security events." "Massive backend controlled-attack evidence." "backend/app/Services/SecurityService.php; docs/evidence/backend-massive-comparison" ""
    "V16.3.4" = New-Mapping "verified" "Security logging failures, AI provider failures, timeouts, malformed output, and storage failures are handled and recorded without exposing internal details." "Seven-case deterministic exceptional-condition experiment." "backend/app/Services/SecurityService.php; backend/app/Http/Controllers/Api/AuditorController.php; docs/evidence/exceptional-conditions/ids-exceptional-conditions_20260729_041613.json" ""
    "V16.4.1" = New-Mapping "partial" "Untrusted payloads are JSON encoded, length limited, or hashed before IDS logging." "Poisoned-log resilience and service tests." "backend/app/Services/SecurityService.php; docs/evidence/poisoned-log-resilience" "Test newline and structured-log injection end to end."
    "V16.5.1" = New-Mapping "verified" "API controllers use generic response helpers, production debug defaults are false, and fault-injection tests reject internal-detail leakage." "Smoke test plus exceptional-condition experiment." "backend/app/Http/Controllers/Api/BaseController.php; scripts/smoke-test.ps1; docs/evidence/exceptional-conditions/ids-exceptional-conditions_20260729_041613.json" ""
    "V16.5.2" = New-Mapping "verified" "IDS AI insight degrades to deterministic decision support when the provider fails or is disabled." "Exceptional-condition tests and AI fallback smoke." "backend/app/Http/Controllers/Api/AuditorController.php; scripts/smoke-test.ps1" ""
    "V16.5.3" = New-Mapping "partial" "Security event logging catches database exceptions and writes a minimal hashed emergency cache record." "Exceptional-condition experiment package." "backend/app/Services/SecurityService.php; docs/evidence/exceptional-conditions/ids-exceptional-conditions_20260729_041613.json" "Add an immutable external sink for simultaneous database and cache failure."
}

$source = Import-Csv $AsvsCsv
$matrix = foreach ($requirement in $source) {
    $mapping = $mappings[$requirement.req_id]
    if (-not $mapping) {
        $mapping = New-Mapping "not_assessed" "" "" "" "Requirement has not yet been mapped to Gurita evidence."
    }

    [pscustomobject]@{
        asvs_id = "v5.0.0-$($requirement.req_id.TrimStart('V'))"
        source_req_id = $requirement.req_id
        level = [int]$requirement.L
        chapter = $requirement.chapter_name
        section = $requirement.section_name
        requirement = $requirement.req_description
        status = $mapping.status
        implementation = $mapping.implementation
        verification = $mapping.verification
        evidence = $mapping.evidence
        gap_or_next_action = $mapping.gap
    }
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$csvPath = Join-Path $OutputDir "asvs-5-traceability_$timestamp.csv"
$jsonPath = Join-Path $OutputDir "asvs-5-traceability_$timestamp.json"
$mdPath = Join-Path $OutputDir "asvs-5-traceability-summary_$timestamp.md"

$matrix | Export-Csv -NoTypeInformation -Encoding UTF8 $csvPath
$summary = $matrix | Group-Object status | Sort-Object Name | ForEach-Object {
    [pscustomobject]@{ status = $_.Name; count = $_.Count }
}
$chapterSummary = $matrix | Group-Object chapter | ForEach-Object {
    [pscustomobject]@{
        chapter = $_.Name
        total = $_.Count
        assessed = @($_.Group | Where-Object { $_.status -ne "not_assessed" }).Count
        verified = @($_.Group | Where-Object { $_.status -eq "verified" }).Count
        gaps = @($_.Group | Where-Object { $_.status -eq "gap" }).Count
    }
}

[pscustomobject]@{
    generated_at = (Get-Date).ToString("o")
    standard = "OWASP ASVS 5.0.0"
    source = $AsvsCsv
    source_sha256 = $actualSha256
    total_requirements = $matrix.Count
    status_summary = $summary
    chapter_summary = $chapterSummary
    requirements = $matrix
} | ConvertTo-Json -Depth 10 | Set-Content -Encoding UTF8 $jsonPath

$md = New-Object System.Collections.Generic.List[string]
$md.Add("# OWASP ASVS 5.0.0 Traceability Summary") | Out-Null
$md.Add("") | Out-Null
$md.Add('Generated from the checksum-pinned official OWASP CSV. This is a traceability inventory, not a certification claim. Unmapped requirements remain explicitly `not_assessed`.') | Out-Null
$md.Add("") | Out-Null
$md.Add(('- Source SHA-256: `{0}`' -f $actualSha256)) | Out-Null
$md.Add("- Total requirements: $($matrix.Count)") | Out-Null
$md.Add(('- Full requirement-level matrix: `{0}`' -f (Split-Path $csvPath -Leaf))) | Out-Null
$md.Add("") | Out-Null
$md.Add("## Status counts") | Out-Null
$md.Add("") | Out-Null
$md.Add("| Status | Count |") | Out-Null
$md.Add("| --- | ---: |") | Out-Null
foreach ($row in $summary) {
    $md.Add("| $($row.status) | $($row.count) |") | Out-Null
}
$md.Add("") | Out-Null
$md.Add("## Chapter coverage") | Out-Null
$md.Add("") | Out-Null
$md.Add("| Chapter | Total | Assessed | Verified | Explicit gaps |") | Out-Null
$md.Add("| --- | ---: | ---: | ---: | ---: |") | Out-Null
foreach ($row in $chapterSummary) {
    $md.Add("| $($row.chapter) | $($row.total) | $($row.assessed) | $($row.verified) | $($row.gaps) |") | Out-Null
}
$md | Set-Content -Encoding UTF8 $mdPath

Write-Host "ASVS traceability CSV: $csvPath" -ForegroundColor Green
Write-Host "ASVS traceability JSON: $jsonPath" -ForegroundColor Green
Write-Host "ASVS traceability summary: $mdPath" -ForegroundColor Green
