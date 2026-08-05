# Gurita LMS

Gurita LMS is a research-grade Learning Management System for SMK Negeri 1
Sragen. It combines role-based learning workflows, secure-by-design
engineering, and a human-in-the-loop LLM-assisted Intrusion Detection System
(IDS).

The thesis anchor is:

> Development of a Learning Management System using an AI-based Intrusion
> Detection System at SMK Negeri 1 Sragen.

The deterministic backend is the runtime detection and enforcement authority.
The LLM provides advisory classification, explanation, and auditor triage; it
does not autonomously block or mitigate users.

## Read This Repository in This Order

1. `README.md` — scope, quick start, and document map.
2. `docs/PROJECT.md` — architecture, development workflow, and tests.
3. `docs/SECURITY.md` — security posture, known risks, and repository safety.
4. `docs/RESEARCH.md` — evidence-backed claims and Q2/Q1 readiness.
5. `docs/DEPLOYMENT.md` — VPS deployment and operations.

Only read `docs/evidence/README.md` when validating a research claim. Files
below `docs/evidence/` are generated evidence, not general documentation.

## Current Stack

| Layer | Verified stack |
| --- | --- |
| Frontend | React 19.2, TypeScript 6.0, Vite 8.1, Tailwind CSS 4.3 |
| Backend | Laravel 13.23, PHP 8.5 |
| AI service | FastAPI 0.140, Python 3.14 |
| Data | PostgreSQL 18.4, Redis 8.8 |
| Edge/runtime | Traefik 3.7, Nginx 1.30, Docker Compose |

## Local Quick Start

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
docker compose up -d --build
docker compose exec -T backend php artisan migrate --seed
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/smoke-test.ps1 -ClearCache
```

The seeded accounts are development data and must never be used in production.
Production deployment does not seed demo users; follow `docs/DEPLOYMENT.md`.

## Current Position

- The modernization and requested research batch 1–5 are complete and
  evidence-backed.
- The core backend/security suite and Docker smoke test pass on the verified
  development stack.
- The project is VPS-configured, but a deployment is not considered validated
  until secrets are rotated, DNS/TLS is live, backup restore is tested, and the
  production checklist is signed.
- Q2-oriented research still needs human, thesis-validation, reproducibility,
  literature, manuscript, and journal-selection work. See `docs/RESEARCH.md`.
