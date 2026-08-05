# AGENTS.md

This file is mandatory reading for every AI agent working on Gurita LMS.

## Mission

Maintain Gurita LMS as both a usable school LMS and a reproducible research
artifact. Optimize for correctness, authorization boundaries, auditability,
measured evidence, and honest claim limits—not demo appearance alone.

## Required Reading

Read only the documents relevant to the task, in this order:

1. `README.md`
2. `docs/PROJECT.md`
3. `docs/SECURITY.md` for security, auth, AI, infrastructure, or Git work
4. `docs/RESEARCH.md` for IDS experiments, metrics, thesis, or publication work
5. `docs/DEPLOYMENT.md` for release or VPS work
6. `docs/evidence/README.md` only when validating research evidence

## Research Anchor

The thesis proposal defines the product as:

> A Learning Management System using an AI-based Intrusion Detection System at
> SMK Negeri 1 Sragen.

Core evaluation expectations are expert validation, user response evaluation,
functional black-box testing, IDS performance testing, controlled attack
simulation, detection rate, and false-positive rate reporting.

## Engineering Rules

- Prefer the existing architecture and service boundaries.
- Use Docker as the default runtime.
- Do not hardcode API keys, model names, credentials, or host-specific secrets.
- Do not remove compatibility routes until all clients are migrated and smoke
  tests pass.
- Keep AI features fail-safe. Provider failure must return deterministic or
  graceful fallback behavior.
- Treat AI security output as decision support, not autonomous enforcement.
- Do not bypass role middleware for convenience.
- Preserve auditability for security actions.
- Never run research reset/truncation scripts against production.

## Documentation Rules

- Write project documentation in English.
- Be explicit about what is implemented, partial, planned, and deprecated.
- Do not claim research metrics unless a primary evidence artifact exists.
- Keep ADDIE, secure by design, IDS, validation, black-box testing, and
  performance evaluation visible.
- Update the relevant core document instead of creating a new planning or
  summary Markdown file.
- Do not add a new project Markdown file unless the information cannot fit in
  `PROJECT.md`, `SECURITY.md`, `RESEARCH.md`, or `DEPLOYMENT.md`.

## Verification

Before reporting completion for code changes, run the most relevant checks:

```powershell
docker compose build frontend
docker compose exec -T backend php -l routes/api.php
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/smoke-test.ps1 -ClearCache
```

Use narrower checks for documentation-only changes. For production
configuration changes, also run:

```powershell
docker compose --env-file .env.production -f docker-compose.prod.yml config --quiet
```

## High-Risk Areas

- Authentication, login throttling, 2FA, and privileged-role access.
- IDS alert generation, deduplication, and mitigation.
- AI timeouts and provider failure modes.
- Security-log exports and checksum verification.
- Course/student authorization boundaries.
- Queries over audit/security tables.
- Secret handling, migrations, backup/restore, and production configuration.

## Strategic Priority

The active milestone is the Q2-oriented evidence and validation package.
Research batch 1–5 is complete. Work batch 6–10 is defined in
`docs/RESEARCH.md`. The massive IDS harness already exists; do not restart it
unless its evidence is stale or invalid.
