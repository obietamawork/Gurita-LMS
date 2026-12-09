# Security Guide

## Position

Secure by design is not obsolete. Gurita uses preventive, detective, and
responsive controls throughout authentication, authorization, request
handling, AI integration, logging, and auditor workflows. The correct claim is
that these controls are implemented and partially verified—not that the
application is ASVS-compliant or production-secure.

Current verification baselines are OWASP Top 10:2025, OWASP ASVS 5.0, OWASP API
Security Top 10:2023, NIST SSDF 1.1, NIST AI RMF, MITRE ATLAS, and the OWASP
Top 10 for LLM Applications.

## Control Posture

| Area | Implemented | Evidence boundary |
| --- | --- | --- |
| Authentication | JWT via httpOnly SameSite=Strict cookie, expiry/blacklist, login throttling, per-request account-status re-validation | Browser bearer-token P0 and stale-session-on-ban gap both resolved and deployed to production 2026-08-07 (were: localStorage/JS-readable token; status checked only at login, not per request) |
| Privileged access | Admin/auditor 2FA challenge plus step-up setup policy; teacher 2FA remains optional | Unconfigured required-role users may read their dashboard; privileged writes remain blocked until setup |
| Authorization | Role middleware and controller ownership checks | Strong baseline; broader object-level testing remains |
| Input/output | Validation, threat signatures, lesson Markdown source preserved for code examples and rendered with raw HTML disabled | Remaining HTML authoring paths need an allowlist contract |
| IDS/audit | Alerts, occurrence counts, action logs, checksum exports, DB-role-enforced append-only audit schema | Retention now runs via a separate admin connection (item 10); operational proof over time still accrues |
| AI safety | Moderation, model-aware cache, poisoned-log prompt, fallback | Advisory only; never claim universal injection resistance |
| Supply chain | Lockfiles, SBOMs, image scans, pinned images | Upstream infrastructure findings remain tracked |
| Exceptional conditions | Fail-closed limiter and provider/database/cache fallbacks | Seven controlled cases passed; infrastructure chaos remains |

## Threat Model Summary

| Threat | Main control | IDS/evidence |
| --- | --- | --- |
| Spoofing/auth failure | 2FA, JWT, throttling | Failed-login and rate-limit alerts |
| Tampering/injection | Validation, ORM, safe rendering | SQLi, XSS, command, path, SSRF, template alerts |
| Repudiation | Actor-aware audit/action logs | Checksummed exports |
| Information disclosure | RBAC and ownership checks | Unauthorized-access alerts |
| Denial of service | Rate limiting and deduplication | Occurrence counters and compression metrics |
| Privilege escalation | Role middleware and policies | Denial plus security alert |
| Prompt/log injection | Moderation and untrusted-data prompting | Prompt blocking and poisoned-log experiments |

## Open Security Risks

1. Rotate every credential that ever appeared in the old tracked `.env`,
   including OpenRouter, database, Redis, `APP_KEY`, and JWT secrets.
2. Do not reuse the current Git history for a public repository; it contains a
   historical OpenRouter-shaped secret. Create a fresh initial history after
   the repository safety check passes.
3. Continue expanding ASVS verification. As of 2026-08-08, 256/345
   requirements (74%) have an explicit status: 91 verified, 47 partial, 79
   not applicable (mostly the unused OAuth/OIDC and WebRTC chapters), 35
   explicit gaps, 3 implemented-unverified, 89 `not_assessed` (mostly Level
   3, the highest-assurance tier — not a realistic target for this
   project's scale). All Level-1 and most Level-2 requirements are covered.
   See `docs/evidence/asvs-5-traceability/` for the full requirement-level
   matrix and `docs/evidence/REPRODUCE.md` for how to regenerate it. The
   most significant individual findings from the 2026-08-07/08 passes are
   items 6-10 below (all four 2026-08-08 findings are now fixed); the rest
   are lower-severity and tracked only in the full matrix.
4. Uploaded files are validated by type and size but are not malware-scanned.
   The unused `scan_for_malware` claim was removed; add a real scanner only
   after privacy, failure-mode, and VPS resource review.
5. Re-scan PostgreSQL, Traefik, and other infrastructure images when upstream
   publishes fixes.
6. **[Found 2026-08-07, ASVS V6.3.2 — passwords rotated same day]** The
   `gurita.online` deployment had accounts matching AdminSeeder's hardcoded
   demo-account pattern (`guru@smkn1sragen.sch.id`,
   `auditor@smkn1sragen.sch.id`; `admin@smkn1sragen.sch.id` no longer
   exists). `DatabaseSeeder.php` correctly gates `AdminSeeder` to
   `local`/`testing` only, so it must have been applied directly against
   this deployment outside the documented `app:create-admin` flow at some
   point. Passwords for both remaining accounts were rotated to fresh
   random values (verified with a live login) — this closes the immediate
   exposure. Still confirm no deployment path can run `AdminSeeder` against
   the real production environment, and replace these accounts with real
   school-email accounts before the actual school rollout (ties to the
   account provisioning approval already required in `docs/RESEARCH.md`).
7. **[Found 2026-08-07, fixed 2026-08-08, ASVS V6.2.10] Forced 90-day
   password rotation conflicted with current guidance.** `config/security.php`
   set `max_age_days = 90` with an explicit "force password change"
   comment, surfaced to users via `User::needsPasswordChange()`. Modern
   ASVS guidance is the opposite: passwords should stay valid until known
   to be compromised or the user rotates them voluntarily — forced
   periodic rotation tends to push people toward weaker, predictable
   passwords (e.g. `Semester1!`, `Semester2!`). **Fix:** removed the
   forced-rotation config and rewrote `needsPasswordChange()` to only flag
   a never-changed initial password; rotation now relies on the existing
   breach-check (`Password::uncompromised()`) and voluntary user-initiated
   changes.
8. **[Found 2026-08-07, fixed 2026-08-08, ASVS V1.3.5] AI-generated content
   was rendered without HTML sanitization on two pages.** `LessonPage.tsx`
   and `AssignmentPage.tsx` render Markdown with `ReactMarkdown`'s
   `skipHtml` prop (raw HTML stripped), but `AIAssistantPage.tsx` (AI chat)
   and `IDSCenterPage.tsx` (AI security insight) rendered AI output
   **without** `skipHtml`. If the AI provider were ever prompt-injected
   into emitting HTML/script-like Markdown, it would have rendered as real
   HTML on those two pages. **Fix:** added `skipHtml` to both, matching the
   rest of the app.
9. **[Found 2026-08-07, fixed 2026-08-08, ASVS V7.4.5] The auditor
   "terminate session" feature did not actually terminate anything.**
   `AuditorController::terminateSession()` (`POST
   /auditor/sessions/{id}/terminate`) only wrote an audit-log entry — it
   never called `JWTAuth::invalidate()` or any other invalidation
   mechanism, so the targeted session's JWT stayed fully valid and usable
   afterward. It also looked up the session id in the wrong table
   (`audit.activity_logs`, when `activeSessions()` actually returns
   `audit.login_attempts` ids), so in practice the endpoint mostly just
   404'd. **Fix:** added a per-user `tokens_invalidated_at` watermark,
   checked on every request (any JWT issued before that timestamp is
   rejected — JWTs are otherwise stateless, so this is how a forced logout
   has to work); `terminateSession()` now looks up the correct table and
   sets the watermark on the target user. Self-termination is explicitly
   blocked. See `backend/tests/Feature/Security/TerminateSessionTest.php`.
10. **[Found 2026-08-07, fixed 2026-08-08, ASVS V16.4.2] Audit logs were not
    tamper-resistant against a compromised application credential — and the
    gap was deeper than first described.** The backend connected as
    `gurita_admin`, which turned out to be the Postgres **cluster
    superuser** (`POSTGRES_USER` in `docker-compose.yml`), not merely an
    over-privileged role — meaning GRANT/REVOKE on the `audit` schema would
    have had no effect at all, since superusers bypass every permission
    check. A compromised application credential (e.g. via SQL injection)
    had unrestricted read/write/delete over the entire database, audit
    trail included. **Fix:** created a new non-superuser role,
    `gurita_app`, that the app now connects as for all request handling —
    full CRUD on business data in `public`, but only `SELECT`/`INSERT` on
    the `audit` schema (verified live: `UPDATE`/`DELETE` both return
    permission-denied for this role). `gurita_admin` is now used only for
    migrations and the `audit:clean` retention command, via a separate
    `pgsql_admin` Laravel connection — neither reachable from untrusted
    HTTP input. See
    `backend/database/migrations/2026_08_08_023703_create_restricted_app_database_role.php`.

## Repository Safety

Never commit:

- `.env*` files except explicit `.example` templates;
- private keys, certificates, tokens, database dumps, backups, or logs;
- uploaded files, production telemetry, student data, or screenshots with PII;
- `graphify-out/`, dependency folders, build output, coverage, caches, or
  local external datasets.

Before every public commit run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/check-repository-safety.ps1
```

The check fails on tracked secret-bearing file types, common credential
patterns, forbidden private/generated paths, or oversized files. A passing scan reduces
accidental exposure risk but does not revoke a leaked credential and does not
sanitize old Git history.

## Provisioning and 2FA

- Student Excel/CSV import, teacher creation, and admin/auditor creation return
  initial credentials only in the immediate response. The admin UI downloads a
  CSV immediately and offers a second explicit download while the one-time
  response is visible. Passwords include cryptographic randomness and are stored
  only as hashes; operators must distribute the file privately and remove local
  copies when no longer needed.
- Spreadsheet mapping is deterministic and local. NIS and student names are not
  sent to an external AI provider; formulas are not evaluated while workbooks
  are read, and admins receive a no-write preview before import.
- `STUDENT_EMAIL_DOMAIN` is deployment configuration, not controller logic.
- An admin or auditor account without configured 2FA lands on its dashboard with a
  setup reminder. Read-only dashboard data is available, while state-changing
  and sensitive operations return `TWO_FACTOR_SETUP_REQUIRED` until setup is
  confirmed. Teacher accounts may enable 2FA voluntarily, but ordinary course,
  enrollment, and assessment work is not blocked by missing 2FA. The required
  role list is deployment-configurable through `TWO_FACTOR_REQUIRED_ROLES`.
- The setup endpoint renders an SVG QR code locally from the `otpauth` URI and
  also exposes the manual key. It does not call an external QR service. The UI
  links to Google Authenticator installation pages, but compatible TOTP apps
  may also be used.
- The login challenge accepts either the current six-digit TOTP or one stored
  recovery code. The UI exposes this as an explicit fallback on the challenge
  screen, and each recovery code is consumed atomically after one successful
  use.
- An enabled user can disable 2FA only after supplying the current password and
  a current TOTP code. Disabling it removes the secret and recovery codes. A
  required-role user can still read dashboard data afterward, but privileged
  writes are blocked until 2FA is configured again.

## Supply-Chain Release Gate

- JavaScript, PHP, and Python dependencies must remain lockfile/pin driven.
- Rebuild and test after every dependency or base-image change.
- Block a release with an unaccepted reachable critical/high finding.
- Keep “no fix available” separate from “no finding.”
- Exclude Mailpit and all research-only switches from production.

## Incident Boundary

LLM output is decision support. Blocking, unblocking, resolving, exporting, and
other mitigation actions must remain authenticated, authorized, attributable,
and human-controlled. Preserve relevant logs and checksums before containment
or cleanup.
