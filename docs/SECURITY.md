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
| Authentication | JWT via httpOnly SameSite=Strict cookie, expiry/blacklist, login throttling | Browser bearer-token P0 resolved 2026-08-07 (was localStorage, JS-readable); production still needs the corresponding frontend redeploy |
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
3. Continue expanding ASVS verification. As of 2026-08-07, all 70 Level-1
   requirements have an explicit status (up from 20 mapped): 41 verified, 27
   partial, 39 not applicable (mostly the unused OAuth/OIDC chapter), 7
   explicit gaps, 3 implemented-unverified. 227 of the full 345 requirements
   (mostly Level 2/3) remain `not_assessed`. See
   `docs/evidence/asvs-5-traceability/` for the full requirement-level
   matrix and `docs/evidence/REPRODUCE.md` for how to regenerate it. Two new
   gaps found during this pass are tracked separately below (items 11-12).
4. **[Found 2026-08-07, live VPS check] No production backup routine exists.**
   `/srv/gurita-backups` (the path `DEPLOYMENT.md` documents) does not exist on
   the VPS; no crontab or systemd timer is scheduled. The only database dump
   present is a manual one-off from 2026-07-29 (pre-PostgreSQL-upgrade
   snapshot). Set up a scheduled `pg_dump` plus a tested restore into a
   separate staging environment before calling backups operational, per
   `DEPLOYMENT.md`'s own "Backup and Restore" section.
5. **[Found 2026-08-07, fixed in repo, not yet deployed] Frontend security
   headers were configured but never actually sent.** `frontend/nginx.conf`
   set CSP/HSTS/X-Frame-Options/X-Content-Type-Options/Referrer-Policy/
   Permissions-Policy at the `server` level, but nginx does not inherit
   server-level `add_header` into a `location` block that defines its own
   `add_header` — every location in that file sets `Cache-Control`, so none
   of the security headers were ever inherited into any real response
   (confirmed by curling the frontend container directly, bypassing Traefik).
   Fixed by moving the headers into `frontend/security-headers.conf` and
   `include`-ing it in each location; verified locally (headers now present
   on `/` and `/assets/*`). The production VPS still serves the old image
   until the next deploy.
6. **[Found 2026-08-07] Stray `.env.production` copies on the VPS.** Two
   `/tmp/gurita-*-backup-20260806/` directories from manual deploy sessions
   contain real production secrets (`.env.production`, `.env.production.bak`).
   File permissions are `600` (not world-readable), but they should not
   persist outside the designated secrets location; delete once confirmed
   unneeded.
7. **[Found 2026-08-07] Backend security response headers are duplicated.**
   Every response carries each of X-Content-Type-Options, X-Frame-Options,
   Referrer-Policy, Permissions-Policy, and Strict-Transport-Security twice —
   Traefik and the Laravel `SecurityHeaders` middleware both appear to apply
   them. Currently harmless (identical values) but a latent drift risk if only
   one side is updated later; identify and remove the redundant layer.
9. Uploaded files are validated by type and size but are not malware-scanned.
   The unused `scan_for_malware` claim was removed; add a real scanner only
   after privacy, failure-mode, and VPS resource review.
10. Re-scan PostgreSQL, Traefik, and other infrastructure images when upstream
    publishes fixes.
11. **[Found 2026-08-07, ASVS V6.3.2] Production accounts match seeder-pattern
    credentials.** `DatabaseSeeder.php` correctly gates `AdminSeeder`'s
    hardcoded demo accounts to `local`/`testing` only, but a live production
    database check found accounts (`admin@smkn1sragen.sch.id`,
    `guru@smkn1sragen.sch.id`, `auditor@smkn1sragen.sch.id`) matching that
    seeder's exact email pattern, with prior successful logins on record —
    meaning it was applied directly against production at some point outside
    the documented `app:create-admin` flow. Rotate every production account
    password immediately (this compounds item 1) and confirm no deployment
    path can run `AdminSeeder` against a real environment.
12. **[Found 2026-08-07, ASVS V7.4.2] Disabling a user does not invalidate
    their existing session.** `AdminController::updateUserStatus`/
    `bulkUpdateUserStatus` change the `status` column but never call
    `JWTAuth::invalidate()`; account status is only checked at login and
    2FA-verification time, not re-validated per request by any middleware. A
    banned/deactivated user's existing JWT stays valid until natural expiry
    (default 60 minutes). Re-validate status on every authenticated request,
    or force-invalidate outstanding tokens when status changes away from
    `active`.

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
