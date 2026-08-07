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
| Input/output | Validation, threat signatures, Markdown without raw HTML | Remaining HTML authoring paths need an allowlist contract |
| IDS/audit | Alerts, occurrence counts, action logs, checksum exports | Retention and tamper resistance need operational proof |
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
3. Continue expanding ASVS verification. As of 2026-08-07, 256/345
   requirements (74%) have an explicit status, up from 25/345 at the start
   of that day: 87 verified, 47 partial, 79 not applicable (mostly the
   unused OAuth/OIDC and WebRTC chapters), 39 explicit gaps, 3
   implemented-unverified, 89 `not_assessed` (mostly Level 3, the
   highest-assurance tier — not a realistic target for this project's
   scale). All Level-1 and most Level-2 requirements are covered. See
   `docs/evidence/asvs-5-traceability/` for the full requirement-level
   matrix and `docs/evidence/REPRODUCE.md` for how to regenerate it. The
   most significant individual findings from this pass are items 6-10
   below; the rest are lower-severity and tracked only in the full matrix.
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
7. **[Found 2026-08-07, ASVS V6.2.10] Forced 90-day password rotation
   conflicts with current guidance.** `config/security.php` sets
   `max_age_days = 90` with an explicit "force password change" comment,
   surfaced to users via `User::needsPasswordChange()`. Modern ASVS
   guidance is the opposite: passwords should stay valid until known to be
   compromised or the user rotates them voluntarily — forced periodic
   rotation tends to push people toward weaker, predictable passwords
   (e.g. `Semester1!`, `Semester2!`). Remove the forced-rotation policy and
   rely on the breach-check (`Password::uncompromised()`) instead — once
   that check is applied consistently (see item 3's evidence for V6.2.12,
   currently registration-only).
8. **[Found 2026-08-07, ASVS V1.3.5] AI-generated content is rendered
   without HTML sanitization on two pages.** `LessonPage.tsx` and
   `AssignmentPage.tsx` render Markdown with `ReactMarkdown`'s `skipHtml`
   prop (raw HTML stripped), but `AIAssistantPage.tsx` (AI chat) and
   `IDSCenterPage.tsx` (AI security insight) render AI output **without**
   `skipHtml`. If the AI provider is ever prompt-injected into emitting
   HTML/script-like Markdown, it would render as real HTML on those two
   pages — add `skipHtml` to both for consistency with the rest of the app.
9. **[Found 2026-08-07, ASVS V7.4.5] The auditor "terminate session" feature
   does not actually terminate anything.** `AuditorController::
   terminateSession()` (`POST /auditor/sessions/{id}/terminate`) only
   writes an audit-log entry — it never calls `JWTAuth::invalidate()` or
   any other invalidation mechanism, so the targeted session's JWT stays
   fully valid and usable afterward. An auditor using this feature would
   reasonably believe they've cut off a compromised session when they
   haven't. Fixing this properly requires a per-session token registry
   (JWT is otherwise stateless) or blacklisting by JTI if the specific
   token can be identified — not a one-line fix, tracked here rather than
   patched immediately.
10. **[Found 2026-08-07, ASVS V16.4.2] Audit logs are not tamper-resistant
    against a compromised application credential.** The single Postgres
    role the backend connects as (`gurita_admin`) has full privileges,
    including `UPDATE`/`DELETE`, on the `audit` schema — the same
    credential that writes audit/security-event logs could also alter or
    erase them if the application itself were compromised (e.g. via a
    successful SQL injection). A separate, append-only database role for
    audit writes would close this. Relates to the existing "Retention and
    tamper resistance need operational proof" note in the Control Posture
    table above.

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
