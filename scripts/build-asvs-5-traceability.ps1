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
