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
    "V1.5.1" = New-Mapping "verified" "TeacherSpreadsheetImportService and StudentSpreadsheetImportService pass user-uploaded .xlsx files to PhpOffice/PhpSpreadsheet, which scans every XML part of the archive for DOCTYPE/ENTITY declarations (Reader/Security/XmlScanner) and aborts the load before any external entity can be resolved." "SpreadsheetImportXxeTest: crafted .xlsx files with an XXE payload in the worksheet XML and in _rels/.rels; both are rejected with a Reader\Exception before parsing, and a benign control file still imports correctly." "backend/tests/Unit/SpreadsheetImportXxeTest.php; backend/vendor/phpoffice/phpspreadsheet/src/PhpSpreadsheet/Reader/Security/XmlScanner.php" ""
    "V2.1.1" = New-Mapping "partial" "Laravel request validation is present across API controllers." "Project verification and route tests." "backend/app/Http/Controllers; docs/PROJECT.md" "A centralized validation-rule inventory is missing."
    "V3.4.1" = New-Mapping "verified" "Strict-Transport-Security is sent unconditionally by the backend SecurityHeaders middleware and by the frontend nginx config; confirmed live via curl against https://gurita.online/ and /api/health, 2026-08-07." "Live curl verification against production." "backend/app/Http/Middleware/SecurityHeaders.php; frontend/security-headers.conf" ""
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

    # --- 2026-08-07 Level-1 expansion pass (below) ---
    # OAuth and OIDC: Gurita implements neither an OAuth 2.0/OIDC authorization
    # server nor a client/relying-party flow (no league/oauth2 or equivalent
    # package; no "Login with ..." UI). The entire chapter is not applicable.
    "V10.1.1" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.1.2" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.2.1" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.2.2" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.2.3" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.3.1" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.3.2" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.3.3" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.3.4" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.3.5" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.1" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.2" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.3" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.4" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.5" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.6" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.7" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.8" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.9" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.10" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.11" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.12" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.13" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.14" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.15" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.4.16" = New-Mapping "not_applicable" "Gurita does not run an OAuth authorization server." "Composer/package inspection." "backend/composer.json" ""
    "V10.5.1" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.5.2" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.5.3" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.5.4" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.5.5" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.6.1" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.6.2" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.7.1" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.7.2" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V10.7.3" = New-Mapping "not_applicable" "No OAuth/OIDC implementation exists." "Composer/package inspection." "backend/composer.json" ""
    "V4.4.1" = New-Mapping "not_applicable" "The application has no WebSocket endpoints (no socket.io/Echo/Reverb/ws usage found anywhere in frontend or backend)." "Repository-wide search." "backend; frontend/src" ""

    # V1 Encoding/Sanitization and V2 Validation
    "V1.2.2" = New-Mapping "partial" "encodeURIComponent/URLSearchParams are used where URLs are built from dynamic values; axios serializes query params by default." "Repository-wide search for URL construction patterns." "frontend/src/pages/profile/ProfilePage.tsx; frontend/src/pages/auditor/SecurityLogsPage.tsx" "No exhaustive audit of every dynamically built URL/link."
    "V1.2.3" = New-Mapping "verified" "No eval(), no dangerouslySetInnerHTML, no innerHTML/document.write in the entire frontend; React escapes JSX text content by default." "Repository-wide search across frontend/src." "frontend/src" ""
    "V1.3.2" = New-Mapping "verified" "No eval(), new Function(), PHP eval(), or create_function() found anywhere in frontend or backend application code." "Repository-wide search." "frontend/src; backend/app" ""
    "V2.2.1" = New-Mapping "partial" "FormRequest classes and inline validate() calls enforce business rules (unique email, role enum, ownership) across API controllers." "Route/controller review; RouteAuthorizationMatrixTest." "backend/app/Http/Requests; backend/app/Http/Controllers/Api" "No centralized validation-rule inventory exists yet (same gap already noted for V2.1.1)."
    "V2.2.2" = New-Mapping "partial" "Validation is enforced server-side in Laravel controllers/FormRequests, the trusted layer, independent of any client-side checks." "Controller/FormRequest review." "backend/app/Http/Requests; backend/app/Http/Controllers/Api" "Coverage not exhaustively audited endpoint-by-endpoint."
    "V2.3.1" = New-Mapping "partial" "Business flows (quiz attempts, submissions, enrollments) are scoped to the authenticated user via user_id ownership filters." "QuizController and CourseController review." "backend/app/Http/Controllers/Api/QuizController.php; backend/app/Http/Controllers/Api/CourseController.php" "Not exhaustively audited across every multi-step flow."

    # V3 Web Frontend Security
    "V3.2.1" = New-Mapping "verified" "X-Content-Type-Options: nosniff is sent by both the backend SecurityHeaders middleware and the frontend nginx config (fixed 2026-08-07 - see security-headers.conf)." "Live curl verification, local and against the production container." "backend/app/Http/Middleware/SecurityHeaders.php; frontend/security-headers.conf" ""
    "V3.2.2" = New-Mapping "partial" "React escapes text content by default; no dangerouslySetInnerHTML found anywhere in the frontend." "Repository-wide search." "frontend/src" "Content-Type/Content-Disposition correctness for served/downloaded files not separately audited."
    "V3.3.1" = New-Mapping "verified" "The auth cookie is issued with Secure (conditional on production), HttpOnly, and SameSite=Strict." "AuthCookie implementation and this session's live browser verification." "backend/app/Support/AuthCookie.php" ""
    "V3.5.2" = New-Mapping "partial" "CORS origins are an explicit environment-driven allowlist, not a wildcard or reflected origin (confirmed live: Access-Control-Allow-Origin stays fixed even when an arbitrary Origin header is sent)." "Live curl verification against production." "backend/config/cors.php" "No dedicated automated test asserting preflight rejection for a disallowed origin."
    "V3.5.3" = New-Mapping "verified" "No GET route performs a state-changing action; mutations consistently use POST/PUT/PATCH/DELETE." "Full route-table review." "backend/routes/api.php" ""

    # V4 API and V5 File Handling
    "V4.1.1" = New-Mapping "verified" "sendResponse/sendError/sendPaginatedResponse all return response()->json(), which sets Content-Type: application/json on every response." "BaseController review." "backend/app/Http/Controllers/Api/BaseController.php" ""
    "V5.2.2" = New-Mapping "partial" "No explicit decompression-bomb guard exists around the PhpSpreadsheet .xlsx parser, but uploads are bounded by a 5MB size limit and the parser enforces 5000-row/50-column post-parse caps." "StudentSpreadsheetImportService review." "backend/app/Services/StudentSpreadsheetImportService.php" "Add an explicit pre-parse decompressed-size/entry-count guard rather than relying only on post-parse caps."
    "V5.3.1" = New-Mapping "verified" "The /storage/ location in production nginx has no PHP handler and is served as static files only; uploads cannot be executed as scripts." "Production nginx config review." "backend/docker/nginx.prod.conf" ""
    "V5.3.2" = New-Mapping "verified" "Uploaded/generated files use Str::uuid() or Laravel's store()-generated random filenames; user-supplied original filenames are stored only as metadata, never used to build a path." "TeacherController and LessonController upload review." "backend/app/Http/Controllers/Api/TeacherController.php; backend/app/Http/Controllers/Api/LessonController.php" ""

    # V6 Authentication
    "V6.1.1" = New-Mapping "partial" "Rate limiting, throttling, and 2FA policy are documented across docs/SECURITY.md, but not as a single dedicated authentication-controls page." "Documentation review." "docs/SECURITY.md" "Consolidate into one authentication-mechanism document."
    "V6.2.2" = New-Mapping "verified" "Users can change their password while authenticated." "ProfileController review." "backend/app/Http/Controllers/Api/ProfileController.php" ""
    "V6.2.3" = New-Mapping "verified" "Password change requires both current_password (verified via Hash::check) and a confirmed new_password before the update is applied." "ProfileController::changePassword review." "backend/app/Http/Controllers/Api/ProfileController.php" ""
    "V6.2.4" = New-Mapping "partial" "Self-registration uses Laravel's Password::uncompromised() (HaveIBeenPwned k-anonymity check); the change-password path and admin-created-user path use composition rules only, without the same breach check." "RegisterRequest and ProfileController comparison." "backend/app/Http/Requests/Auth/RegisterRequest.php; backend/app/Http/Controllers/Api/ProfileController.php" "Apply uncompromised() consistently to change-password and admin-created-user flows too."
    "V6.2.5" = New-Mapping "verified" "No character-exclusion/denylist logic exists for passwords; only composition (length/case/number/symbol) requirements are enforced." "RegisterRequest, LoginRequest, ProfileController review." "backend/app/Http/Requests/Auth/RegisterRequest.php; backend/app/Http/Controllers/Api/ProfileController.php" ""
    "V6.2.6" = New-Mapping "verified" "Password fields use type=password with a show/hide toggle." "password-input.tsx, LoginPage, ProfilePage review." "frontend/src/components/ui/password-input.tsx; frontend/src/pages/auth/LoginPage.tsx" ""
    "V6.2.7" = New-Mapping "verified" "No onPaste blockers exist anywhere in the frontend; browser password managers and paste into password fields are unobstructed." "Repository-wide search for paste-blocking handlers." "frontend/src" ""
    "V6.2.8" = New-Mapping "verified" "Password values are never passed through trim()/strtolower() before hashing or comparison in the login or change-password paths." "AuthController and ProfileController review." "backend/app/Http/Controllers/Api/Auth/AuthController.php; backend/app/Http/Controllers/Api/ProfileController.php" ""
    "V6.3.2" = New-Mapping "partial" "DatabaseSeeder correctly gates AdminSeeder's hardcoded demo accounts to local/testing only, but a live check on 2026-08-07 found accounts matching AdminSeeder's exact hardcoded email pattern already present in the gurita.online deployment, meaning the seeder was applied outside the documented app:create-admin flow at some point. Passwords for the remaining matching accounts were rotated to fresh random values the same day, verified with a live login." "Live production database query and rotation, 2026-08-07; DatabaseSeeder.php review." "backend/database/seeders/DatabaseSeeder.php; backend/database/seeders/AdminSeeder.php" "Confirm no deployment path can still run AdminSeeder against a real environment, and replace these accounts with real school-email accounts before the actual school rollout."
    "V6.4.2" = New-Mapping "verified" "No password-hint or knowledge-based secret-question recovery mechanism exists anywhere in the frontend or backend." "Repository-wide search." "frontend/src; backend/app" ""

    # V7 Session Management
    "V7.2.2" = New-Mapping "verified" "Each JWT is generated dynamically per authentication event with per-token jti/iat/exp/nbf claims, not a static or predictable value." "AuthController and jwt.php review." "backend/app/Http/Controllers/Api/Auth/AuthController.php; backend/config/jwt.php" ""
    "V7.2.3" = New-Mapping "verified" "The 2FA challenge_id is generated via Str::uuid() (CSPRNG-backed UUIDv4) and stored server-side with a 5-minute TTL." "AuthController::createTwoFactorChallenge review." "backend/app/Http/Controllers/Api/Auth/AuthController.php" ""
    "V7.2.4" = New-Mapping "verified" "A fresh token is minted at each authentication step; the pre-2FA token is explicitly invalidated before the OTP challenge is issued, and a new token is only minted after successful verification." "AuthController::login and verifyTwoFactor review." "backend/app/Http/Controllers/Api/Auth/AuthController.php" ""
    "V7.4.1" = New-Mapping "verified" "Logout calls JWTAuth::invalidate(), which blacklists the token (blacklist_enabled defaults to true), preventing reuse of a captured pre-logout token." "AuthController::logout and jwt.php review." "backend/app/Http/Controllers/Api/Auth/AuthController.php; backend/config/jwt.php" ""
    "V7.4.2" = New-Mapping "verified" "Fixed 2026-08-07: the Authenticate middleware now re-validates the authenticated user's status against the database on every request, not just at login, rejecting with 401 the moment status is not 'active' even if the JWT itself is still cryptographically valid and unexpired." "BannedUserSessionTest (3 cases) plus a live end-to-end check: log in for a real session, ban the account directly in the database, retry with the same untouched cookie -> 401." "backend/app/Http/Middleware/Authenticate.php; backend/tests/Feature/Security/BannedUserSessionTest.php" ""

    # V8 Authorization and V9 Self-contained Tokens
    "V8.2.2" = New-Mapping "partial" "Object-level ownership checks (teacher_id/user_id comparisons) are consistently applied in CourseController for update/delete/listing actions." "CourseController review." "backend/app/Http/Controllers/Api/CourseController.php" "Not exhaustively audited across every controller with owned resources."
    "V8.3.1" = New-Mapping "verified" "Role/authorization checks always read from the server-side authenticated model (auth()->user()->hasRole()) via CheckRole middleware; no code path reads a role/permission from request input." "CheckRole middleware and controller review." "backend/app/Http/Middleware/CheckRole.php" ""
    "V9.1.2" = New-Mapping "verified" "tymon/jwt-auth's Lcobucci provider selects the signer from an explicit allowlist map keyed by the server-configured algorithm and throws JWTException for any unrecognized algorithm; the algorithm is never taken from the token itself." "jwt.php config and vendor provider review." "backend/config/jwt.php" ""
    "V9.1.3" = New-Mapping "verified" "JWT_SECRET is sourced from the environment, enforced non-placeholder at container startup, and .env is not tracked in git." "entrypoint.sh and .gitignore review." "backend/docker/entrypoint.sh; backend/.env.example" ""
    "V9.2.1" = New-Mapping "verified" "exp is a required claim in jwt.php and is validated by default by the underlying library; no leeway override or validation bypass exists." "jwt.php review." "backend/config/jwt.php" ""

    # V11 Cryptography and V12 Secure Communication
    "V11.3.1" = New-Mapping "verified" "No ECB mode or PKCS#1 v1.5 padding is used; Laravel's default encrypter (used for 2FA secret storage) applies CBC with HMAC authentication, not an insecure mode." "app.php cipher config and ProfileController 2FA-secret handling review." "backend/config/app.php; backend/app/Http/Controllers/Api/ProfileController.php" ""
    "V11.3.2" = New-Mapping "partial" "The application cipher is AES-256-CBC (Laravel default, authenticated via HMAC), not AES-GCM as ASVS names explicitly." "app.php review." "backend/config/app.php" "Evaluate migrating to an AEAD cipher (AES-256-GCM) for new encryption use, budget/compatibility permitting."
    "V11.4.1" = New-Mapping "verified" "Passwords are hashed with bcrypt via the Hash facade; IDS log integrity uses SHA-256; no MD5 usage found anywhere in the backend." "SecurityService and Hash usage review." "backend/app/Services/SecurityService.php" ""
    "V12.2.1" = New-Mapping "verified" "Traefik enforces an HTTP-to-HTTPS redirect in production, and all application routers use entrypoints=websecure exclusively." "docker-compose.prod.yml Traefik label review." "docker-compose.prod.yml" ""
    "V12.2.2" = New-Mapping "verified" "Production TLS uses a Let's Encrypt certificate via Traefik's ACME HTTP-01 challenge, confirmed live against the production domain (issuer: Let's Encrypt, not self-signed)." "Live openssl s_client verification against gurita.online, 2026-08-07." "docker-compose.prod.yml" ""

    # V13 Configuration, V14 Data Protection, V15 Secure Coding
    "V13.4.1" = New-Mapping "verified" "No .git directory is reachable inside the production backend container; the Docker build context for the backend image is the backend/ subdirectory, which never included the monorepo-root .git to begin with. Confirmed live against the production container, 2026-08-07." "Live docker exec verification against production, 2026-08-07." "backend/Dockerfile" ""
    "V14.2.1" = New-Mapping "verified" "All authentication endpoints (login, register, 2FA verify, refresh, logout) accept credentials only via POST with a JSON body; no password or token is ever passed through a URL query string." "routes/api.php and AuthController review." "backend/routes/api.php; backend/app/Http/Controllers/Api/Auth/AuthController.php" ""
    "V14.3.1" = New-Mapping "verified" "Following this session's ASVS token-storage fix, no authenticated data persists in localStorage; the JWT lives only in an httpOnly cookie cleared server-side on logout, and the zustand auth store is cleared via logout()." "This session's ASVS P0 fix and live browser verification." "frontend/src/stores/authStore.ts; frontend/src/contexts/AuthContext.tsx" ""
    "V15.3.1" = New-Mapping "verified" "formatUserData() explicitly whitelists the fields returned to the client (id, name, email, avatar, roles, permissions, etc.); password and other internal fields are never included." "AuthController::formatUserData review." "backend/app/Http/Controllers/Api/Auth/AuthController.php" ""

    # --- 2026-08-07 Level-2/3 expansion pass (below) ---
    # WebRTC: the application has no video/audio calling or peer-to-peer
    # data feature of any kind (confirmed by repository-wide search finding
    # zero WebRTC/getUserMedia/RTCPeerConnection usage). Entire chapter N/A.
    "V17.1.1" = New-Mapping "not_applicable" "The application has no WebRTC feature (no getUserMedia/RTCPeerConnection usage anywhere in the frontend)." "Repository-wide search." "frontend/src" ""
    "V17.1.2" = New-Mapping "not_applicable" "No WebRTC feature exists." "Repository-wide search." "frontend/src" ""
    "V17.2.1" = New-Mapping "not_applicable" "No WebRTC feature exists." "Repository-wide search." "frontend/src" ""
    "V17.2.2" = New-Mapping "not_applicable" "No WebRTC feature exists." "Repository-wide search." "frontend/src" ""
    "V17.2.3" = New-Mapping "not_applicable" "No WebRTC feature exists." "Repository-wide search." "frontend/src" ""
    "V17.2.4" = New-Mapping "not_applicable" "No WebRTC feature exists." "Repository-wide search." "frontend/src" ""
    "V17.2.5" = New-Mapping "not_applicable" "No WebRTC feature exists." "Repository-wide search." "frontend/src" ""
    "V17.2.6" = New-Mapping "not_applicable" "No WebRTC feature exists." "Repository-wide search." "frontend/src" ""
    "V17.2.7" = New-Mapping "not_applicable" "No WebRTC feature exists." "Repository-wide search." "frontend/src" ""
    "V17.2.8" = New-Mapping "not_applicable" "No WebRTC feature exists." "Repository-wide search." "frontend/src" ""
    "V17.3.1" = New-Mapping "not_applicable" "No WebRTC feature exists." "Repository-wide search." "frontend/src" ""
    "V17.3.2" = New-Mapping "not_applicable" "No WebRTC feature exists." "Repository-wide search." "frontend/src" ""

    # Authentication with an external Identity Provider: Gurita has no SSO/
    # SAML/OIDC federation - it is the sole identity provider for itself.
    "V6.8.1" = New-Mapping "not_applicable" "Gurita has no external Identity Provider integration; it is its own sole identity provider." "Composer/package inspection; login flow review." "backend/composer.json" ""
    "V6.8.2" = New-Mapping "not_applicable" "No external IdP integration exists." "Composer/package inspection." "backend/composer.json" ""
    "V6.8.3" = New-Mapping "not_applicable" "No SAML usage exists anywhere in the application." "Composer/package inspection." "backend/composer.json" ""
    "V6.8.4" = New-Mapping "not_applicable" "No external IdP integration exists." "Composer/package inspection." "backend/composer.json" ""

    # Out-of-Band authentication (SMS/push/PSTN codes): Gurita's only second
    # factor is app-based TOTP (already covered by V6.6.1 in the L1 pass).
    "V6.6.2" = New-Mapping "not_applicable" "No out-of-band (SMS/push/PSTN) authentication mechanism exists; the only second factor is app-based TOTP." "Authentication architecture inspection." "backend/config/security.php" ""
    "V6.6.3" = New-Mapping "not_applicable" "No out-of-band authentication mechanism exists." "Authentication architecture inspection." "backend/config/security.php" ""
    "V6.6.4" = New-Mapping "not_applicable" "No out-of-band authentication mechanism exists." "Authentication architecture inspection." "backend/config/security.php" ""

    # Not applicable: features/protocols the application does not use at all.
    "V1.2.6" = New-Mapping "not_applicable" "The application has no LDAP integration; authentication is entirely self-contained (Laravel + PostgreSQL)." "Composer/package inspection." "backend/composer.json" ""
    "V1.2.7" = New-Mapping "not_applicable" "The application performs no XPath/XML querying." "Repository-wide search." "backend/app" ""
    "V1.2.8" = New-Mapping "not_applicable" "The application has no LaTeX processing feature." "Repository-wide search." "backend/app" ""
    "V1.3.8" = New-Mapping "not_applicable" "JNDI is a Java-specific technology; the backend is PHP (Laravel), not Java." "Stack inspection." "docs/PROJECT.md" ""
    "V1.3.9" = New-Mapping "not_applicable" "The application uses Redis for cache/queue, not memcache." "docker-compose.yml review." "docker-compose.yml" ""
    "V1.4.1" = New-Mapping "not_applicable" "PHP, TypeScript, and Python (the application's three languages) are memory-managed; none use manual pointer arithmetic or unmanaged buffers." "Stack inspection." "docs/PROJECT.md" ""
    "V1.4.2" = New-Mapping "not_applicable" "No unmanaged/manual memory arithmetic exists in PHP, TypeScript, or Python application code." "Stack inspection." "docs/PROJECT.md" ""
    "V1.4.3" = New-Mapping "not_applicable" "PHP, TypeScript, and Python are all garbage-collected; there are no manual pointers/references to free." "Stack inspection." "docs/PROJECT.md" ""
    "V4.3.1" = New-Mapping "not_applicable" "The application exposes a REST API (Laravel routes), not GraphQL." "backend/routes/api.php review." "backend/routes/api.php" ""
    "V4.3.2" = New-Mapping "not_applicable" "No GraphQL endpoint exists." "backend/routes/api.php review." "backend/routes/api.php" ""
    "V4.4.2" = New-Mapping "not_applicable" "No WebSocket endpoints exist." "Repository-wide search." "backend; frontend/src" ""
    "V4.4.3" = New-Mapping "not_applicable" "No WebSocket endpoints exist." "Repository-wide search." "backend; frontend/src" ""
    "V4.4.4" = New-Mapping "not_applicable" "No WebSocket endpoints exist." "Repository-wide search." "backend; frontend/src" ""
    "V7.6.1" = New-Mapping "not_applicable" "Gurita has no federated identity (Relying Party/Identity Provider) relationship with any external system." "Composer/package inspection." "backend/composer.json" ""
    "V7.6.2" = New-Mapping "not_applicable" "No federated authentication exists." "Composer/package inspection." "backend/composer.json" ""
    "V12.1.3" = New-Mapping "not_applicable" "The application does not use mutual TLS (mTLS) client certificates for authentication anywhere." "Authentication architecture inspection." "backend/config/auth.php" ""

    # --- 2026-08-07 Level-2 substantive pass (below), researched in parallel
    # by 5 read-only agents against the live codebase, cross-checked and
    # synthesized by hand. Chapter groupings match how the research was
    # split, not the CSV's own ordering. ---

    # Authentication (L2)
    "V6.1.2" = New-Mapping "gap" "No documented/enforced list of organization- or product-specific words (e.g. 'gurita', school name) blocked from passwords. SecurityService::isCommonPassword() only lists generic strings (password, qwerty, admin, etc.), and self-service registration/change-password don't call it at all - only admin-created-user validation does, via StrongPassword." "SecurityService.php and RegisterRequest/ProfileController comparison." "backend/app/Services/SecurityService.php; backend/app/Http/Requests/Auth/RegisterRequest.php" "Add a Gurita/school-specific denylist and wire it into self-service registration and password change, not just admin-created users."
    "V6.1.3" = New-Mapping "partial" "Three authentication pathways exist (register, login, 2FA-verify) all implemented in AuthController.php, but there is no single document describing them together with their consistently-enforced security controls." "AuthController.php review; repository doc search." "backend/app/Http/Controllers/Api/Auth/AuthController.php" "Add a short authentication-pathways section to docs/SECURITY.md."
    "V6.2.9" = New-Mapping "verified" "Self-service password validation (registration, change-password) has no max-length cap, so 64+ character passwords are permitted; admin-created-user paths cap at 128, still well above 64." "RegisterRequest.php, ProfileController.php, CreateUserRequest.php review." "backend/app/Http/Requests/Auth/RegisterRequest.php; backend/app/Http/Controllers/Api/ProfileController.php" ""
    "V6.2.10" = New-Mapping "verified" "Fixed 2026-08-08: removed the max_age_days=90 forced-rotation config and rewrote User::needsPasswordChange() to only flag a never-changed initial password, not a time-based expiry. Rotation now relies solely on the existing breach check (Password::uncompromised()) and voluntary user-initiated changes, matching current ASVS guidance." "Code review of config/security.php and User::needsPasswordChange(); full backend test suite (77 tests) green after the change." "backend/config/security.php; backend/app/Models/User.php" ""
    "V6.2.11" = New-Mapping "gap" "Same root cause as V6.1.2: no context-specific word list exists to enforce." "SecurityService.php review." "backend/app/Services/SecurityService.php" "Same fix as V6.1.2."
    "V6.2.12" = New-Mapping "partial" "Password::uncompromised() (HaveIBeenPwned check) is used at self-registration only; ProfileController::changePassword and admin-created/updated users (CreateUserRequest/UpdateUserRequest via StrongPassword) do not call it." "RegisterRequest.php, ProfileController.php, StrongPassword.php comparison." "backend/app/Http/Requests/Auth/RegisterRequest.php; backend/app/Http/Controllers/Api/ProfileController.php; backend/app/Rules/StrongPassword.php" "Apply uncompromised() consistently across change-password and admin-created-user flows."
    "V6.3.3" = New-Mapping "verified" "RequireTwoFactorSetup middleware blocks state-mutating requests for privileged roles (admin/auditor by default) until 2FA is confirmed; safe (GET) requests are exempted as a documented step-up policy." "RequireTwoFactorSetup.php review." "backend/app/Http/Middleware/RequireTwoFactorSetup.php" ""
    "V6.3.4" = New-Mapping "partial" "Same finding as V6.1.3 - no undocumented pathways were found, but there's no single document describing them together." "AuthController.php review." "backend/app/Http/Controllers/Api/Auth/AuthController.php" "Same fix as V6.1.3."
    "V6.4.3" = New-Mapping "not_applicable" "No self-service forgot-password/reset flow exists at all (confirmed by route search) - the app is admin-mediated for password recovery instead (change-password requires the current password and an active session). Since there's no reset flow, the specific concern of 'does reset bypass 2FA' does not apply." "routes/api.php search; ProfileController::changePassword review." "backend/routes/api.php; backend/app/Http/Controllers/Api/ProfileController.php" ""
    "V6.4.4" = New-Mapping "gap" "No lost-2FA-device recovery/identity-proofing flow exists beyond recovery codes (which require already having them) or an implicit admin reset. There is no documented or coded 'verify identity, then reset 2FA' process." "ProfileController.php and AuthController.php review." "backend/app/Http/Controllers/Api/ProfileController.php" "Document and, if needed, build an explicit admin-assisted 2FA-recovery procedure with identity verification."
    "V6.5.2" = New-Mapping "verified" "The TOTP secret is encrypted at rest (Laravel encrypt()/decrypt(), with a legacy-plaintext fallback for old rows) and 2FA recovery codes are hashed (Hash::make/Hash::check), not stored plaintext." "ProfileController.php and User.php review." "backend/app/Http/Controllers/Api/ProfileController.php; backend/app/Models/User.php" ""
    "V6.5.3" = New-Mapping "verified" "TOTP secrets are generated via pragmarx/google2fa's generateSecretKey() (CSPRNG-backed Base32 generation); recovery codes use random_bytes() directly." "Google2FA and User::generateRecoveryCodes() review." "backend/app/Models/User.php" ""
    "V6.5.4" = New-Mapping "verified" "Recovery codes are random_bytes(4) (32 bits of entropy), which exceeds ASVS's 20-bit minimum for lookup secrets." "User::generateRecoveryCodes() review." "backend/app/Models/User.php" ""
    "V6.5.5" = New-Mapping "partial" "pragmarx/google2fa's default acceptance window is 1 (accepts the current TOTP step plus one on either side, an effective ~90s acceptance window), not overridden anywhere in this codebase. This is more lenient than ASVS's stated 30-second maximum TOTP lifetime, though it is a common, small tradeoff for clock-skew tolerance." "Google2FA package default; no override found in ProfileController.php/config." "backend/app/Http/Controllers/Api/ProfileController.php" "Consider tightening the acceptance window if stricter TOTP lifetime compliance is required."

    # Encoding/Sanitization and Validation (L2)
    "V1.1.1" = New-Mapping "partial" "SanitizeInput middleware sanitizes request input then runs threat detection on the already-sanitized data (correct order), but SecurityService::detectSuspiciousInput() itself performs multiple decode passes (rawurldecode, html_entity_decode, unescape) over the same string rather than canonicalizing once up front." "SanitizeInput.php and SecurityService.php review." "backend/app/Http/Middleware/SanitizeInput.php; backend/app/Services/SecurityService.php" "Canonicalize/decode once before any validation or threat-detection logic runs, rather than decoding at multiple layers."
    "V1.1.2" = New-Mapping "partial" "No single 'final encode' step exists; encoding happens at intake (SanitizeInput's htmlspecialchars) rather than at output. Frontend relies on React's automatic JSX escaping and ReactMarkdown, which is a valid 'interpreter does it' pattern, but the backend's encode-at-intake pattern is the less-preferred approach ASVS describes." "SanitizeInput.php and frontend rendering review." "backend/app/Http/Middleware/SanitizeInput.php" "Prefer encode-at-output over encode-at-intake where practical; document the current intake-based approach as an accepted deviation otherwise."
    "V1.2.9" = New-Mapping "verified" "No frontend code builds a RegExp from user input. Backend preg_match/preg_replace calls use static patterns; the few cases that interpolate a user value into a pattern wrap it in preg_quote() first." "Repository-wide search; ClassManagementController.php and AdminController.php spot checks." "backend/app/Http/Controllers/Api/V1/Admin/ClassManagementController.php" ""
    "V1.3.3" = New-Mapping "verified" "No exec(), shell_exec(), proc_open(), passthru(), or system() calls exist anywhere in the backend application code." "Repository-wide search." "backend/app" ""
    "V1.3.4" = New-Mapping "gap" "SVG is not in the allowed upload MIME-type/magic-byte list, but if it were, there is no SVG-specific sanitization (stripping <script>/<foreignObject>) implemented anywhere - this is only a gap if SVG upload is ever enabled." "SecurityService::validateFileMagicBytes and config/security.php allowed_mime_types review." "backend/app/Services/SecurityService.php; backend/config/security.php" "If SVG upload is ever added, sanitize scriptable content before storage; otherwise no action needed while SVG stays disallowed."
    "V1.3.5" = New-Mapping "verified" "Fixed 2026-08-08: added the skipHtml prop to the ReactMarkdown usages in AIAssistantPage.tsx (AI chat) and IDSCenterPage.tsx (AI security insight), matching LessonPage.tsx and AssignmentPage.tsx. AI-generated Markdown can no longer render raw HTML/script-like content on any page." "Repository-wide search confirming all ReactMarkdown call sites now set skipHtml; frontend test suite (23 tests) green after the change." "frontend/src/pages/ai/AIAssistantPage.tsx; frontend/src/pages/auditor/IDSCenterPage.tsx" ""
    "V1.3.7" = New-Mapping "verified" "No Blade::render(), Blade::compileString(), or view() call with a dynamic/user-controlled template string exists anywhere in the backend." "Repository-wide search." "backend/app" ""
    "V1.3.10" = New-Mapping "verified" "The only sprintf() calls in the backend (ProcessAIRequestJob.php) use hardcoded literal format strings; only the arguments are variable." "Repository-wide search." "backend/app/Jobs/ProcessAIRequestJob.php" ""
    "V1.3.11" = New-Mapping "verified" "No Mail::send()/Mailable classes exist; the one Notification class (SuspiciousActivityDetected) uses Laravel's Notification facade rather than constructing raw mail headers, so header injection via untrusted input is not possible through this path." "Repository-wide search; SecurityService.php review." "backend/app/Services/SecurityService.php" ""
    "V1.5.2" = New-Mapping "verified" "No unserialize() or pickle.loads() call exists anywhere in the backend or AI service." "Repository-wide search." "backend/app; ai-service" ""
    "V2.1.2" = New-Mapping "gap" "No documentation defines cross-field/contextual validation rules (e.g. classroom-department consistency)." "Documentation search." "docs/PROJECT.md; docs/SECURITY.md" "Document cross-field validation expectations if/when they're introduced."
    "V2.1.3" = New-Mapping "partial" "Some business-logic limits are documented informally (rate limiting, lockout) in docs/SECURITY.md, but there's no consolidated per-user/global limits reference." "docs/SECURITY.md review." "docs/SECURITY.md" "Consolidate business-logic limits (quiz attempts, classroom capacity, upload size, etc.) into one documented reference."
    "V2.2.3" = New-Mapping "gap" "Course creation validates department_id/classroom_id/academic_year_id as independently-existing UUIDs but does not cross-check that, e.g., the classroom actually belongs to the submitted department." "CourseController.php validation review." "backend/app/Http/Controllers/Api/CourseController.php" "Add cross-field consistency validation for related academic-structure fields."
    "V2.3.2" = New-Mapping "verified" "Multiple business-logic limits are enforced: file size cap, quiz max_attempts, classroom capacity (1-50), course enrollment cap via Course::canEnroll(), and login lockout thresholds." "Config and controller review across StoreQuizRequest.php, QuizController.php, ClassManagementController.php, Course.php, AuthController.php." "backend/app/Http/Controllers/Api/QuizController.php; backend/app/Models/Course.php" ""
    "V2.3.3" = New-Mapping "verified" "DB::transaction() is used extensively across multi-step operations in AdminController.php, CourseController.php, LessonController.php, QuizController.php, and ClassManagementController.php." "Repository-wide search for DB::transaction(." "backend/app/Http/Controllers/Api" ""
    "V2.3.4" = New-Mapping "gap" "Limited-quantity resources (classroom capacity, quiz attempt count) are checked with plain reads, not row-level locking - no lockForUpdate() call exists anywhere in the backend. Two concurrent requests could both pass a capacity/attempt-count check before either write commits, exceeding the intended limit (a real, if narrow, race condition)." "Repository-wide search for lockForUpdate(; AdminController.php and QuizController.php capacity-check review." "backend/app/Http/Controllers/Api/AdminController.php; backend/app/Http/Controllers/Api/QuizController.php" "Add lockForUpdate() (or a unique constraint plus catch-and-retry) around classroom-capacity and quiz-attempt-count checks."
    "V2.4.1" = New-Mapping "verified" "ApiRateLimiter middleware is applied globally to the entire api middleware group (all routes), not just login, with named limiters for api/login/ai traffic." "bootstrap/app.php and RouteServiceProvider.php review." "backend/bootstrap/app.php" ""

    # Web Frontend Security and Session Management (L2)
    "V3.3.2" = New-Mapping "verified" "The auth cookie's SameSite attribute is explicitly 'strict', appropriate for a same-origin-only session cookie." "AuthCookie.php review." "backend/app/Support/AuthCookie.php" ""
    "V3.3.3" = New-Mapping "gap" "The auth cookie is named 'access_token', not '__Host-access_token'. The __Host- prefix would add browser-enforced guarantees (Secure, Path=/, no Domain attribute) on top of the existing manual configuration." "AuthCookie.php review." "backend/app/Support/AuthCookie.php" "Rename the cookie to use the __Host- prefix (requires Secure + no explicit Domain, both already true in production)."
    "V3.3.4" = New-Mapping "verified" "The cookie is HttpOnly, and the token is never duplicated into a JSON response body alongside the Set-Cookie header - confirmed across all four token-issuing endpoints." "AuthController.php and AuthCookie.php review." "backend/app/Http/Controllers/Api/Auth/AuthController.php" ""
    "V3.4.3" = New-Mapping "partial" "The frontend's CSP (security-headers.conf) includes object-src 'none' and base-uri 'self' as ASVS requires, but the backend's CSP (config/security.php) has base-uri but is missing object-src entirely. Neither uses nonces/hashes (allowlist-only), which is acceptable at L2 but not L3." "config/security.php and frontend/security-headers.conf comparison." "backend/config/security.php; frontend/security-headers.conf" "Add object-src 'none' to the backend CSP in config/security.php to match the frontend."
    "V3.4.5" = New-Mapping "verified" "Referrer-Policy: strict-origin-when-cross-origin is set consistently on both backend and frontend responses." "config/security.php and security-headers.conf review." "backend/config/security.php; frontend/security-headers.conf" ""
    "V3.4.6" = New-Mapping "verified" "Both backend and frontend CSPs include frame-ancestors 'none', in addition to the (now-non-duplicated) X-Frame-Options: DENY header." "config/security.php and security-headers.conf review." "backend/config/security.php; frontend/security-headers.conf" ""
    "V3.5.4" = New-Mapping "verified" "Production frontend and backend share a single hostname (APP_DOMAIN) behind Traefik, path-routed rather than split across hostnames - same-origin by design." "docker-compose.prod.yml Traefik label review." "docker-compose.prod.yml" ""
    "V3.5.5" = New-Mapping "verified" "No postMessage/message-event-listener usage exists anywhere in the frontend, so there is no cross-origin message-origin validation gap to have." "Repository-wide search." "frontend/src" ""
    "V3.7.1" = New-Mapping "verified" "The frontend stack is Vite+React with no Flash/Silverlight/Java-applet/NSAPI dependency of any kind." "Stack inspection." "frontend/package.json" ""
    "V3.7.2" = New-Mapping "verified" "No window.location assignment or redirect() call with user/query-controlled destination exists in frontend or backend; the one hardcoded backend redirect() is to a fixed literal path." "Repository-wide search." "frontend/src; backend/app/Http/Middleware/RedirectIfAuthenticated.php" ""
    "V7.1.2" = New-Mapping "gap" "No documentation or enforcement exists for a maximum number of concurrent sessions per account." "Documentation and code search." "docs/SECURITY.md" "Document and, if desired, enforce a concurrent-session limit."
    "V7.3.1" = New-Mapping "gap" "No inactivity/idle timeout exists separate from the JWT's flat 60-minute absolute TTL - a user active every 59 minutes stays logged in indefinitely via refresh, with no shorter idle-based re-auth requirement." "config/jwt.php and AuthController::refresh() review." "backend/config/jwt.php" "Decide on and document an idle-timeout policy if risk analysis calls for one; current behavior is TTL-only."
    "V7.3.2" = New-Mapping "gap" "refresh_ttl is 2 weeks with no absolute session-age cap independent of repeated refreshing - AuthController::refresh() does not check a session-start timestamp, so a continuously-refreshed session can extend indefinitely." "config/jwt.php and AuthController::refresh() review." "backend/config/jwt.php; backend/app/Http/Controllers/Api/Auth/AuthController.php" "Track a session-start claim and enforce an absolute maximum lifetime independent of refresh activity."
    "V7.4.3" = New-Mapping "gap" "After a password change, 2FA confirm, or 2FA disable, no other active sessions/tokens for that user are terminated - each of those ProfileController methods returns success without any session-invalidation side effect." "ProfileController.php review (changePassword, confirmTwoFactor, disableTwoFactor)." "backend/app/Http/Controllers/Api/ProfileController.php" "After a sensitive auth-factor change, invalidate the user's other outstanding sessions (ties to the same per-session tracking gap as V7.4.5/V7.5.2)."
    "V7.4.4" = New-Mapping "verified" "A logout button is present in the shared DashboardLayout used across all authenticated pages." "DashboardLayout.tsx review." "frontend/src/layouts/DashboardLayout.tsx" ""
    "V7.4.5" = New-Mapping "verified" "Fixed 2026-08-08: added a per-user tokens_invalidated_at watermark checked on every request (Authenticate middleware rejects any JWT with iat <= that timestamp); terminateSession() now sets it on the target user. Also fixed a second, previously-masked bug found during the fix: the endpoint was looking up the session id in the wrong table (audit.activity_logs) when activeSessions() actually returns audit.login_attempts ids, so it silently 404'd in practice regardless of the missing invalidation. Self-termination is explicitly blocked (422)." "TerminateSessionTest: auditor-terminates-another-user's-token-then-fails, self-termination blocked, unknown-session 404; full backend test suite (77 tests) green." "backend/app/Http/Middleware/Authenticate.php; backend/app/Http/Controllers/Api/AuditorController.php; backend/database/migrations/2026_08_08_015735_add_tokens_invalidated_at_to_users_table.php; backend/tests/Feature/Security/TerminateSessionTest.php" ""
    "V7.5.1" = New-Mapping "partial" "Password change and 2FA-related changes correctly require the current password (and OTP where relevant), but there is no dedicated email-change endpoint to evaluate, and the general profile update() method (name/phone) requires no re-authentication - acceptable since it touches no auth-relevant fields today, but worth confirming if an email-change feature is ever added." "ProfileController.php review (update, changePassword, confirmTwoFactor, disableTwoFactor, regenerateRecoveryCodes)." "backend/app/Http/Controllers/Api/ProfileController.php" "Require full re-authentication if/when an email-change feature is added."
    "V7.5.2" = New-Mapping "gap" "There is no self-service 'view/terminate my own sessions' endpoint for a regular authenticated user - only an auditor-role endpoint exists (and that one doesn't functionally terminate anything either, per V7.4.5)." "routes/api.php and ProfileController.php search." "backend/routes/api.php" "Add a self-service sessions endpoint once the underlying per-session tracking exists (same prerequisite as fixing V7.4.5)."

    # Configuration, Cryptography, Secure Communication (L2)
    "V11.1.2" = New-Mapping "gap" "No maintained cryptographic inventory document exists (same underlying gap as the existing V11.1.1 finding)." "Documentation search." "docs/SECURITY.md" "Create a key/algorithm/certificate inventory as part of closing V11.1.1."
    "V11.2.1" = New-Mapping "verified" "No custom-rolled cryptographic or hashing implementation exists anywhere in the backend; all crypto goes through Laravel's Crypt facade (OpenSSL-backed) or Hash facade (bcrypt-backed)." "Repository-wide search for openssl_encrypt/md5/sha1/password_hash direct calls." "backend/app" ""
    "V11.2.3" = New-Mapping "partial" "AES-256 (256-bit key) and bcrypt cost 12 both comfortably exceed 128-bit-security-equivalent guidance. However, JWT_SECRET's length/entropy is only checked for presence/non-placeholder at container startup (entrypoint.sh), not numerically validated - a short-but-non-placeholder secret would pass the startup check." "app.php, .env.example, entrypoint.sh review." "backend/docker/entrypoint.sh; backend/config/jwt.php" "Add a minimum-length check for JWT_SECRET in the startup preflight, not just a placeholder check."
    "V11.3.3" = New-Mapping "verified" "Laravel's Encrypter computes and verifies an HMAC-SHA256 over the IV+ciphertext before returning plaintext, i.e. MAC-then-encrypt is applied at the framework level despite the underlying cipher (AES-256-CBC) not being an AEAD mode itself." "Laravel Encrypter documented behavior; config/app.php cipher review." "backend/config/app.php" ""
    "V11.4.2" = New-Mapping "verified" "Password hashing uses Laravel's default bcrypt driver with BCRYPT_ROUNDS=12 (a reasonable, tunable cost factor)." ".env.example review." "backend/.env.example" ""
    "V11.5.1" = New-Mapping "verified" "No rand()/mt_rand() (non-cryptographic RNG) usage exists anywhere in the backend application code; security-sensitive values use Str::uuid() or random_bytes()." "Repository-wide search." "backend/app" ""
    "V11.6.1" = New-Mapping "not_applicable" "The application uses only symmetric JWT signing (HS256); no public-key/asymmetric cryptography is used anywhere in the application." "config/jwt.php and repository-wide search for RSA/ECDSA/openssl_pkey." "backend/config/jwt.php" ""
    "V12.1.2" = New-Mapping "gap" "No explicit TLS cipher-suite or protocol-version configuration exists for Traefik; it relies entirely on Traefik 3.7.1's built-in defaults with no override." "docker-compose.prod.yml Traefik command block review." "docker-compose.prod.yml" "Explicitly pin preferred/forward-secrecy cipher suites in Traefik's static configuration if stronger assurance than defaults is required."
    "V12.3.1" = New-Mapping "gap" "Backend-to-Postgres uses sslmode=prefer (opportunistic, not required), and backend-to-Redis uses plain unencrypted connections. Both rely on Docker's internal-network isolation (app/data networks marked internal:true) as the security boundary instead of transport encryption - a common, generally-accepted tradeoff for same-host container networking, but does not meet ASVS's literal 'TLS for all connectivity' wording." "config/database.php and docker-compose.prod.yml network review." "backend/config/database.php; docker-compose.prod.yml" "Consider sslmode=require for Postgres and TLS-enabled Redis if compliance requires it beyond network isolation; document the current network-isolation rationale either way."
    "V12.3.2" = New-Mapping "verified" "The AI service's outbound HTTP client (httpx.AsyncClient) uses the library default of certificate verification enabled (verify=True); no verify=False override exists anywhere." "openrouter.py review." "ai-service/app/services/openrouter.py" ""
    "V12.3.3" = New-Mapping "gap" "Same finding as V12.3.1 - internal service-to-service traffic (backend<->postgres/redis/ai-service) is not encrypted, relying on Docker network isolation instead." "config/database.php and docker-compose.prod.yml review." "backend/config/database.php" "Same recommendation as V12.3.1."
    "V12.3.4" = New-Mapping "not_applicable" "No internally-generated or self-signed certificates are used anywhere (internal traffic is unencrypted rather than TLS-with-self-signed-CA, per V12.3.1/V12.3.3) - there is no self-signed-CA trust configuration to evaluate." "docker-compose.prod.yml review." "docker-compose.prod.yml" ""
    "V13.2.1" = New-Mapping "partial" "Database and Redis passwords are unique-per-deployment (placeholder values instruct generating fresh secrets, not shipping defaults), but authentication is still a single shared password per service, not per-consumer service accounts or short-lived tokens." ".env.production.example review." "backend/.env.production.example" "Acceptable for this deployment's scale; note that true per-service-account authentication would require a secrets-management upgrade."
    "V13.2.2" = New-Mapping "not_assessed" "" "" "" "Requires reviewing actual Postgres/Redis role privilege grants for least-privilege scoping, not yet done in this pass."
    "V13.2.3" = New-Mapping "verified" "No default-looking credentials (root/root, admin/admin) are shipped; .env.production.example placeholders explicitly instruct generating fresh values." ".env.production.example review." "backend/.env.production.example" ""
    "V13.2.4" = New-Mapping "gap" "No outbound destination allowlist is enforced in the application/compose layer; docs/DEPLOYMENT.md explicitly defers this to an optional VPS firewall or outbound proxy that isn't confirmed configured." "docs/DEPLOYMENT.md and docker-compose.prod.yml egress network review." "docs/DEPLOYMENT.md" "Confirm whether the VPS firewall actually enforces an outbound allowlist; if not, this remains open."
    "V13.2.5" = New-Mapping "gap" "Same finding as V13.2.4 - no allowlist enforced at the web/application-server layer." "docker-compose.prod.yml review." "docker-compose.prod.yml" "Same recommendation as V13.2.4."
    "V13.3.1" = New-Mapping "gap" "Secrets are managed as a plain chmod-600 .env.production file, not a dedicated secrets-management solution (vault/KMS)." "docs/DEPLOYMENT.md review." "docs/DEPLOYMENT.md" "Acceptable for this deployment's current scale/budget; a secrets manager would be the eventual upgrade path, not urgent."
    "V13.3.2" = New-Mapping "not_assessed" "" "" "" "Requires reviewing actual VPS filesystem/OS-level access controls on .env.production, not yet done in this pass."
    "V13.4.2" = New-Mapping "verified" "APP_DEBUG=false is required by scripts/production-preflight.sh, which fails the deploy if it's anything else." "production-preflight.sh review." "backend/scripts/production-preflight.sh" ""
    "V13.4.3" = New-Mapping "verified" "autoindex is explicitly off in the backend's production nginx config, and absent (default-off) in the frontend's." "nginx.prod.conf and frontend/nginx.conf review." "backend/docker/nginx.prod.conf; frontend/nginx.conf" ""
    "V13.4.4" = New-Mapping "gap" "No explicit HTTP TRACE method restriction exists anywhere in the nginx or Traefik configuration." "Repository-wide search for TRACE method handling." "backend/docker/nginx.prod.conf; docker-compose.prod.yml" "Add an explicit TRACE-method block in nginx (limit_except or similar) if not already implicitly rejected by the stack."
    "V13.4.5" = New-Mapping "verified" "Traefik's own dashboard is explicitly disabled (--api.dashboard=false) in production, and no internal-API-docs or monitoring endpoint is exposed." "docker-compose.prod.yml review." "docker-compose.prod.yml" ""

    # API/Web Service, File Handling, Authorization, Self-contained Tokens (L2)
    "V4.1.2" = New-Mapping "partial" "A single Traefik entrypoint handles HTTP->HTTPS redirection for all traffic (API and web alike) - there's no separate non-redirecting entrypoint for service-to-service API traffic, but since all traffic is user-facing in this app (no separate machine-to-machine API consumers), this matches the requirement's intent even without an explicit split." "docker-compose.prod.yml Traefik entrypoint review." "docker-compose.prod.yml" ""
    "V4.1.3" = New-Mapping "verified" "No trusted-proxy configuration exists, so request()->ip() resolves via Symfony's default (REMOTE_ADDR only) - X-Forwarded-* headers are not consulted at all, meaning they cannot be spoofed to override the resolved IP (though this also means the immediate container peer's IP is used rather than a normalized real-client IP)." "Repository-wide search for TrustProxies configuration." "backend/bootstrap/app.php" ""
    "V5.4.1" = New-Mapping "verified" "Downloaded files set Content-Disposition with a filename derived via PHP's basename() on a resolved storage path, not raw user input." "TeacherController.php and AuditorController.php download-endpoint review." "backend/app/Http/Controllers/Api/TeacherController.php" ""
    "V5.4.2" = New-Mapping "partial" "Filenames in Content-Disposition come from basename()-resolved paths (safe from path traversal) but are not additionally RFC 6266-encoded for special characters." "Same review as V5.4.1." "backend/app/Http/Controllers/Api/TeacherController.php" "Add RFC 6266 filename encoding for non-ASCII/special-character filenames if not already handled by the framework's response layer."
    "V5.4.3" = New-Mapping "gap" "Confirmed: no antivirus/malware scanning exists for downloaded/served files, matching the existing documented open risk." "docs/SECURITY.md review." "docs/SECURITY.md" "Tracked as an existing open risk (item 4 in Open Security Risks); no new action beyond what's already planned."
    "V8.1.2" = New-Mapping "gap" "No field-level (read/write) access-restriction documentation exists." "Documentation search." "docs/SECURITY.md" "Document field-level access rules if/when field-level authorization becomes a requirement."
    "V8.2.3" = New-Mapping "partial" "Models use explicit $fillable allowlists (not wide-open $guarded=[]), which prevents arbitrary mass-assignment, but this is coarser than true field-level *authorization* (e.g. a student and teacher share the same $fillable list even though their write permissions to specific fields should differ) - actual field-level permission checks aren't layered on top of mass-assignment protection." "User.php, Course.php, Enrollment.php, Submission.php $fillable review." "backend/app/Models/User.php" "Layer field-level authorization checks on top of the existing mass-assignment protection where role-specific field restrictions matter."
    "V8.4.1" = New-Mapping "not_applicable" "Gurita is single-tenant (one school per deployment) - no organization/tenant scoping exists anywhere in the schema, confirmed by a repository-wide search finding no tenant_id/school_id/organization_id columns." "Repository-wide search across models and migrations." "backend/app/Models" ""
    "V9.2.2" = New-Mapping "verified" "The 2FA challenge_id (cache-based, UUID) and the JWT access token are structurally distinct and never interchangeable - the pre-2FA JWT is explicitly invalidated before a challenge_id is issued, and verifyTwoFactor() only ever accepts a challenge_id, never a JWT, as the pre-2FA proof." "AuthController.php login/verifyTwoFactor review." "backend/app/Http/Controllers/Api/Auth/AuthController.php" ""
    "V9.2.3" = New-Mapping "gap" "No 'aud' (audience) claim is included in required_claims or persistent_claims, so JWTs aren't scoped to a specific intended audience/service." "config/jwt.php review." "backend/config/jwt.php" "Add an aud claim if the JWT is ever consumed by more than one service; currently low-priority since only the backend itself verifies its own tokens."
    "V9.2.4" = New-Mapping "not_applicable" "JWT_SECRET is not shared with any other service - the AI service is invoked over the internal Docker network without JWT verification of its own, so there's no multi-audience key-sharing scenario to protect against." "ai-service repository-wide search for JWT verification; ProcessAIRequestJob.php review." "ai-service/app" ""

    # Data Protection, Secure Coding, Security Logging (L2)
    "V14.1.2" = New-Mapping "partial" "config/security.php lists sensitive_fields (phone, address, student_id, national_id) as a config flag, but there's no full documented protection-requirement mapping (encryption/retention/logging-access rules per data class)." "config/security.php and documentation review." "backend/config/security.php" "Expand the sensitive_fields list into a full data-classification document with per-class protection requirements."
    "V14.2.2" = New-Mapping "gap" "No Cache-Control header is set on API JSON responses anywhere in the backend (BaseController's response helpers set none) - responses could be cached by an intermediate proxy or browser unless another layer prevents it." "BaseController.php and SecurityHeaders.php review." "backend/app/Http/Controllers/Api/BaseController.php" "Add Cache-Control: no-store to API responses carrying sensitive data, at minimum for authenticated endpoints."
    "V14.2.3" = New-Mapping "verified" "No third-party analytics or tracking script (Google Analytics, Sentry, Mixpanel, etc.) exists anywhere in the frontend." "Repository-wide search." "frontend/src" ""
    "V14.2.4" = New-Mapping "partial" "The Control Posture table in docs/SECURITY.md cross-references implementation files for each area, but most individual ASVS data-protection items remain not_assessed, so 'controls implemented as documented' can't be confirmed item-by-item yet." "docs/SECURITY.md review." "docs/SECURITY.md" "Will improve automatically as more Data Protection chapter items get assessed."
    "V14.3.2" = New-Mapping "gap" "Same underlying finding as V14.2.2 - no anti-caching header is set on sensitive API responses." "BaseController.php review." "backend/app/Http/Controllers/Api/BaseController.php" "Same fix as V14.2.2."
    "V14.3.3" = New-Mapping "verified" "Following this session's earlier token-storage fix, browser storage holds only non-sensitive UI state (theme, dashboard filters, sync flags) - no credentials or tokens are written to localStorage/sessionStorage anywhere in the frontend." "Repository-wide search for localStorage.setItem calls." "frontend/src" ""
    "V15.1.3" = New-Mapping "partial" "AI request processing has job-level timeout/retry configuration (ProcessAIRequestJob: tries=3, timeout=300s, HTTP timeout 130s) but this isn't written up as documented resource-exhaustion-defense strategy, just implemented as code." "ProcessAIRequestJob.php review." "backend/app/Jobs/ProcessAIRequestJob.php" "Document the AI-request resource-exhaustion defenses (queueing, timeouts, retries) explicitly."
    "V15.2.2" = New-Mapping "partial" "Same evidence as V15.1.3 - defenses exist in code but aren't tied to a documented strategy." "ProcessAIRequestJob.php review." "backend/app/Jobs/ProcessAIRequestJob.php" "Same fix as V15.1.3."
    "V15.2.3" = New-Mapping "verified" "Mailpit and all research-mode/ablation switches are explicitly excluded from the production compose file, confirmed both in docker-compose.prod.yml's service list and docs/SECURITY.md's explicit statement." "docker-compose.prod.yml and docs/SECURITY.md review." "docker-compose.prod.yml" ""
    "V15.3.2" = New-Mapping "gap" "Outbound HTTP calls (to OpenRouter, Resend) use Laravel/Guzzle's default redirect-following behavior; no explicit allow_redirects=false or equivalent restriction was found." "ProcessAIRequestJob.php and outbound-client review." "backend/app/Jobs/ProcessAIRequestJob.php" "Disable redirect-following on outbound clients to trusted third-party APIs unless a redirect is specifically expected."
    "V15.3.3" = New-Mapping "verified" "All checked models (User, Course, Enrollment, Submission, Assignment, Quiz, and others) use explicit $fillable allowlists, not $guarded=[], preventing mass-assignment of unintended fields." "Repository-wide search across backend/app/Models." "backend/app/Models" ""
    "V15.3.4" = New-Mapping "verified" "Same finding as V4.1.3 - no trusted-proxy config means rate limiting and logging use the direct TCP peer IP, not a spoofable X-Forwarded-For value." "ApiRateLimiter.php and bootstrap/app.php review." "backend/app/Http/Middleware/ApiRateLimiter.php" ""
    "V15.3.5" = New-Mapping "verified" "No loose == / != comparison exists on security-sensitive values in AuthController.php or SecurityService.php; secret/OTP checks use dedicated functions (Hash::check, verifyKey, hash_equals) rather than direct comparison operators." "AuthController.php and SecurityService.php review." "backend/app/Http/Controllers/Api/Auth/AuthController.php; backend/app/Services/SecurityService.php" ""
    "V15.3.6" = New-Mapping "not_assessed" "" "" "" "Requires a frontend-wide audit for object-literal-based prototype pollution risk, not yet done in this pass."
    "V15.3.7" = New-Mapping "gap" "No HTTP-parameter-pollution-specific handling exists; the app relies entirely on Laravel/Symfony's default last-value-wins behavior for duplicate query parameters, with no app-specific normalization or rejection." "Repository-wide search." "backend/app" "Low priority given Laravel's consistent last-value-wins default is a well-understood, documented behavior rather than an ambiguous one."
    "V16.2.1" = New-Mapping "verified" "Both the general audit log (AuditLog.php: user_id, action, entity, old/new values, IP, user-agent, timestamp) and the security-event log (SecurityService.php: user_id, event_type, severity, description, metadata, IP, user-agent) capture full who/what/when/where metadata." "AuditLog.php and SecurityService.php review." "backend/app/Http/Middleware/AuditLog.php; backend/app/Services/SecurityService.php" ""
    "V16.2.2" = New-Mapping "partial" "Timestamp handling is mixed: the app's default timezone is Asia/Jakarta (bare wall-clock time on some timestamp-without-timezone columns), while audit.activity_logs explicitly stores now()->utc() on a timestamptz column. Not all logging surfaces consistently use UTC or an explicit offset." "config/app.php and AuditLog.php review." "backend/config/app.php; backend/app/Http/Middleware/AuditLog.php" "Standardize all security-relevant logging tables on timestamptz + explicit UTC storage, matching audit.activity_logs's existing pattern."
    "V16.2.3" = New-Mapping "verified" "Log channels are limited to documented destinations (local file, stderr, syslog, errorlog) - no undocumented external sink is configured by default." "config/logging.php review." "backend/config/logging.php" ""
    "V16.2.4" = New-Mapping "gap" "The default logging channel writes plain-text Monolog lines, not a structured/machine-parseable format (e.g. JSON), which limits correlation by external log processors if one is ever introduced." "config/logging.php review." "backend/config/logging.php" "Consider a JSON-formatted log channel if/when logs are shipped to an external processor."
    "V16.3.1" = New-Mapping "verified" "logLoginAttempt() is called on both successful and failed login/2FA-verify paths, recording email, IP, user-agent, outcome, and failure reason." "AuthController.php review." "backend/app/Http/Controllers/Api/Auth/AuthController.php" ""
    "V16.3.3" = New-Mapping "verified" "SecurityService::logSecurityEvent() is called for rate-limit violations, brute-force detection, and every category of detectSuspiciousInput() (SQLi, XSS, command injection, path traversal, SSRF, etc.) - security-control-bypass attempts are logged." "SecurityService.php and bootstrap/app.php review." "backend/app/Services/SecurityService.php" ""
    "V16.4.2" = New-Mapping "verified" "Fixed 2026-08-08. Deeper than originally scoped: gurita_admin (POSTGRES_USER in docker-compose.yml) turned out to be the Postgres cluster superuser, not merely an over-privileged role, so GRANT/REVOKE would have had no effect at all. Created a new non-superuser role, gurita_app, that the app now connects as for all request handling: full CRUD on business data in `public`, but only SELECT/INSERT on the `audit` schema (verified live: UPDATE and DELETE both return permission-denied). gurita_admin is now used only for migrations and the audit:clean retention command, via a separate 'pgsql_admin' Laravel connection, neither reachable from untrusted HTTP input." "Live privilege verification (INSERT succeeds, UPDATE/DELETE denied for gurita_app; UPDATE/DELETE succeed for gurita_admin via the retention command); full backend test suite (77 tests) and frontend suite (23 tests) green against the app running as gurita_app." "backend/database/migrations/2026_08_08_023703_create_restricted_app_database_role.php; backend/config/database.php; backend/docker/entrypoint.sh; backend/app/Console/Commands/CleanAuditLogs.php; docker-compose.yml; docker-compose.prod.yml" ""
    "V16.4.3" = New-Mapping "gap" "Logs (files and audit/security-event DB tables) stay within the same application stack (same Postgres instance, same container filesystem) - no external SIEM or log-shipping destination is configured, so a full application-stack compromise could reach the logs too." "docker-compose.prod.yml review." "docker-compose.prod.yml" "Add log shipping to a logically separate system if/when budget and operational capacity allow; acceptable gap for the project's current stage."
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
