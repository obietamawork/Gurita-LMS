# Gurita LMS

A school Learning Management System with a built-in intrusion detection
system: rule-based detection raises the alerts, a human auditor decides what
to do, and an LLM only advises.

**Role:** Sole developer and researcher. Undergraduate thesis, Informatics
Engineering Education, Universitas Muhammadiyah Surakarta (graduated August
2026): *A Learning Management System using an AI-based Intrusion Detection
System at SMK Negeri 1 Sragen.*

## Highlights

- **97.79% of 9,000 simulated attacks detected** by the rule-based IDS inside
  the real Laravel backend, with **0 false alarms on 1,000 normal requests**.
  Measured in a local test environment; see [Results](#results).
- **The AI advises and never enforces.** An LLM, called through a separate
  FastAPI service, explains and prioritizes alerts for auditors. It cannot
  block users. It scored 97.50% when classifying 1,000 labeled log entries
  and passed 80 of 80 tests where malicious instructions were planted in the
  logs.
- **Alert deduplication:** 8,841 alert occurrences stored as 1,026 rows
  (about 88% fewer), with the exact occurrence count kept on each row.
- **A complete four-role LMS:** admin, teacher, student, and auditor, with
  courses, lessons, quizzes, and assignments. Security is built in: JWT in an
  httpOnly cookie, required 2FA for admins and auditors, role-based access
  checks on the API, and an audit log the application can only append to.
- **Reproducible evidence:** every number below links to its JSON artifact,
  and [`REPRODUCE.md`](docs/evidence/REPRODUCE.md) gives the command, seed,
  and SHA-256 checksum for each one.

## Screenshots

| IDS Center overview (auditor) | IDS action log with exports (auditor) |
| --- | --- |
| ![IDS Center overview with open-alert, critical/high, resolved, and blocked-IP counters above the AI Security Insight panel](docs/screenshots/ids-center-overview.png) | ![Immutable IDS action log with CSV, JSON, and NDJSON export buttons and resolve, block, and unblock entries](docs/screenshots/ids-action-log.png) |
| **Course editor (teacher)** | **Lesson page** |
| ![Course editor's Modules and Lessons tab with drag handles, module image, and lesson list](docs/screenshots/course-editor-modules.png) | ![Text lesson rendered from Markdown next to the course outline and progress bar](docs/screenshots/lesson-page.png) |

Captured on 2026-12-09 from the local Docker environment with seeded demo
accounts. The interface is in Indonesian. In the overview, the AI Security
Insight panel shows its deterministic fallback mode; see
[Project Status](#project-status).

## Results

All numbers below were measured in a **local Docker test environment** with
generated traffic. They were not measured on a production server or at the
school.

| What was measured | Result | Test set | Evidence |
| --- | --- | --- | --- |
| Attack detection, rule-based IDS on the live backend | **97.79%** (95% CI 97.46–98.07%) | 9,000 simulated attacks across 9 attack types | [JSON](docs/evidence/backend-massive-comparison/backend-massive-results_20260722_043433.json) |
| False alarms on normal traffic | **0 of 1,000** (95% upper bound 0.38%) | 1,000 normal LMS requests | [JSON](docs/evidence/paper-metrics/ids-paper-metrics_20260722_044919.json) |
| Third-party public dataset ([ModSec-AdvLearn](https://github.com/pralab/modsec-advlearn)) | **93.30%** detection, **3.00%** false-alarm rate | 1,000 attacks (500 adversarial), 500 legitimate requests | [JSON](docs/evidence/external-validation/modsec-advlearn-context-matched/modsec-advlearn-backend_20260729_023729.json) |
| LLM alert classification | **97.50%** exact-label accuracy | 1,000 labeled log entries (900 attack, 100 normal) | [JSON](docs/evidence/llm-classification/taxonomy-v4-1000/llm-classification-summary_20260729_003643.json) |
| Prompt injection planted in log fields | **80 of 80** passed | 80 poisoned log entries | [JSON](docs/evidence/poisoned-log-resilience/poisoned-log-resilience-summary_20260722_064532.json) |
| Alert deduplication | 8,841 occurrences in **1,026 rows** (8.6×, ~88% fewer) | Alert table snapshot after the 9,000-attack run | [JSON](docs/evidence/paper-metrics/ids-paper-metrics_20260722_044919.json) |

How to read these numbers:

- The two LLM rows used `deepseek/deepseek-v4-flash` through OpenRouter. LLM
  output varies between runs, so a rerun gives close but not identical
  scores. The stack's current default model is a different one.
- The LLM classification score comes from a research script that sends
  labeled log entries through the same FastAPI service. Inside the app, the
  IDS Center uses the LLM to summarize recent alerts in plain language,
  rank their risk, and suggest actions to the auditor.
- Limitations and the full result set are in
  [`docs/RESEARCH.md`](docs/RESEARCH.md).

### Detection approaches compared

| Approach | How it was tested | Attacks detected (recall) | Notes |
| --- | --- | --- | --- |
| Rule-based engine, in the backend | Real HTTP requests against Laravel; 9,000 attacks, 1,000 normal | **97.79%** | 0 false alarms. This is the deployed design. |
| Rule-based signatures, offline | 7,682 labeled payloads (6,682 attacks, 1,000 normal) | 94.19% | 0% false-alarm rate |
| Random Forest (scikit-learn, 100 trees) | Same 7,682 payloads, 30% held-out test split | 87.93% | Accuracy 89.50%, F1 93.58% |
| Hybrid: rules + LLM triage | Two layers measured separately | 97.79% runtime, 98.33% LLM triage | Reported side by side, not merged into one score |

Evidence:
[`ids-final-comparison_20260729_015313.json`](docs/evidence/final-paper-comparison/ids-final-comparison_20260729_015313.json),
produced from
[`scripts/baseline-comparison/final_comparison.py`](scripts/baseline-comparison/final_comparison.py)
and the backend run above.

## Architecture

```mermaid
flowchart LR
    browser([Browser])
    traefik["Traefik<br/>reverse proxy, TLS"]
    fe["Frontend<br/>React SPA on Nginx"]
    api["Backend<br/>Laravel API + rule-based IDS"]
    ai["AI service<br/>FastAPI, internal only"]
    llm["OpenRouter<br/>LLM provider"]
    pg[("PostgreSQL")]
    redis[("Redis")]
    worker["Queue worker<br/>and scheduler"]

    browser -->|HTTPS| traefik
    traefik -->|"/"| fe
    traefik -->|"/api"| api
    api --> pg
    api --> redis
    api -->|"internal HTTP"| ai
    ai --> redis
    ai -->|HTTPS| llm
    worker --> pg
    worker --> redis
```

| Service | Responsibility |
| --- | --- |
| Traefik | Single entry point. Routes `/api` to the backend and everything else to the frontend; terminates TLS in production. |
| Frontend | React single-page app served by Nginx. One interface per role; talks only to `/api/v1`. |
| Backend | Laravel on PHP-FPM behind Nginx. Authentication, 2FA, role checks, LMS workflows, the rule-based IDS, and the audit trail. It is the only service that makes security decisions. |
| AI service | FastAPI gateway reachable only from inside the Docker network. Moderates prompts, caches responses in Redis, falls back to a second model, and calls the LLM provider. Its output is advisory. |
| PostgreSQL | Application data, IDS alerts, and an `audit` schema the application's database role can only read and append to. |
| Redis | Cache, sessions, queues, rate limits, and the AI response cache. |
| Queue worker and scheduler | Background jobs such as alert emails, and audit-log retention. The scheduler runs in the production Compose file. |

**What happens to a suspicious request:**

1. The backend's input middleware checks every request against signature
   rules for SQL injection, XSS, command injection, path traversal, SSRF,
   template injection, XXE, and prompt injection. It checks the raw input
   and several decoded forms, such as URL-decoded and HTML-decoded text.
   Rate limits and login throttling cover brute force.
2. A match is stored as an IDS alert. Repeats from the same IP and alert type
   within 60 seconds increase `occurrence_count` on the existing alert
   instead of adding a row. New high or critical alerts email admins and
   auditors through the queue.
3. In the IDS Center, an auditor triages, annotates, marks false positives,
   resolves, or records a mitigation. High and critical alerts require
   explicit approval before mitigation. Every action goes to an action log
   that exports as CSV, JSON, or NDJSON with a SHA-256 checksum.
4. When the auditor opens the IDS Center, the backend sends a summary of
   recent alerts to the AI service. The prompt treats all log content as
   untrusted data. If the AI service is unavailable or rejects the request,
   the backend returns a deterministic summary instead.

## Features by Role

- **Admin:** users, students (Excel/CSV import with a preview before
  saving), teachers, classes and academic years, courses, audit logs, and AI
  usage logs.
- **Teacher:** courses built from modules and lessons (text, PDF, video),
  drag-to-reorder, quizzes, assignments, a review center with a gradebook,
  and AI tools for drafting content and quizzes.
- **Student:** enrolled courses, lessons with progress tracking, timed
  quizzes with limited attempts, assignment submission, and an AI study
  assistant.
- **Auditor:** IDS Center (summary, quick triage, queue and history),
  security logs, and active sessions with forced logout.

## Current Stack

| Layer | Verified stack |
| --- | --- |
| Frontend | React 19.2, TypeScript 6.0, Vite 8.1, Tailwind CSS 4.3 |
| Backend | Laravel 13.23, PHP 8.5 |
| AI service | FastAPI 0.140, Python 3.14 |
| Data | PostgreSQL 18.4, Redis 8.8 |
| Edge/runtime | Traefik 3.7, Nginx 1.30, Docker Compose |

## Run Locally

Prerequisites: Docker Desktop with Docker Compose, and PowerShell (the helper
scripts are PowerShell). An OpenRouter API key is optional.

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
docker compose up -d --build
docker compose exec -T backend php artisan migrate --seed
curl http://localhost/api/health
```

Open **http://localhost**. Always use this address, which goes through
Traefik. The auth cookie is same-origin, so signing in on the direct
container ports (`5173`, `8000`) does not work.

Login is limited to 5 attempts per minute per IP. All local traffic shares
one Docker network IP, so if sign-in returns HTTP 429, wait a minute.

**Configuration.** All settings are in [`.env.example`](.env.example) and
[`backend/.env.example`](backend/.env.example). Their placeholder values work
only for local development. AI features need `OPENROUTER_API_KEY`. Without
it, the IDS Center shows a rule-generated summary, the AI assistant reports
that it is unavailable, and the rest of the LMS works normally.

**Local demo accounts.** `AdminSeeder` creates these accounts only when
`APP_ENV` is `local` or `testing`. Production seeding skips them.

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@smkn1sragen.sch.id` | `Admin@Gurita2026` |
| Teacher | `guru@smkn1sragen.sch.id` | `Guru@Gurita2026` |
| Student | `siswa@smkn1sragen.sch.id` | `Siswa@Gurita2026` |
| Auditor | `auditor@smkn1sragen.sch.id` | `Auditor@Gurita2026` |

Admin and auditor accounts can read their dashboards right away, but every
write action stays blocked until they set up TOTP 2FA.

**Tests.** The backend suite runs in its container; the frontend suite
(Vitest) needs Node.js on the host.

```powershell
docker compose exec -T backend php artisan test
cd frontend; npm ci; npm test -- --run
```

## Reproduce the Results

[`docs/evidence/REPRODUCE.md`](docs/evidence/REPRODUCE.md) lists one command
per result, run against the local Docker stack, with the expected output and
the SHA-256 checksum of the canonical artifact.

- Backend-only experiments (detection, false alarms, deduplication,
  external dataset) make no LLM calls and are free to rerun. The detection
  run uses a fixed dataset and seed.
- The LLM experiments need your own `OPENROUTER_API_KEY`. The provider bills
  for these calls, and the 1,000-case run is slow because requests are
  spaced out to respect rate limits.
- The ModSec-AdvLearn dataset is not included. Download it from
  [pralab/modsec-advlearn](https://github.com/pralab/modsec-advlearn) into
  `external-datasets/modsec-advlearn/` before running that experiment.

## Project Status

- **Implemented and tested locally:** the four-role LMS, the rule-based IDS
  with deduplication, the IDS Center, LLM advice with a deterministic
  fallback, and the evaluation harness behind the results above. A 61-case
  role-based black-box test run was executed on 2026-08-07.
- **Partial:** OWASP ASVS 5.0 traceability covers all 345 requirements, but
  only part of them are verified, so this is not a compliance claim.
  Frontend automated tests cover only the auth and session flow. Teacher
  subjects are not yet a normalized curriculum catalog.
- **Known issues:** the IDS Center's AI insight falls back to the
  deterministic summary when the recent-alert context exceeds the AI
  service's 4,000-character request limit. A mitigation records an IP block,
  but no middleware rejects requests from that IP yet.
- **Not done yet:** a validated production deployment (TLS, backup restore,
  monitoring), rollout at the school, a study with real auditors, and signed
  expert and user validation. See [`docs/RESEARCH.md`](docs/RESEARCH.md).

## Documentation

| Document | Contents |
| --- | --- |
| [`docs/PROJECT.md`](docs/PROJECT.md) | Architecture, academic data model, development workflow, tests |
| [`docs/SECURITY.md`](docs/SECURITY.md) | Security controls, threat model, known risks |
| [`docs/RESEARCH.md`](docs/RESEARCH.md) | Supported results, claim limits, remaining research work |
| [`docs/evidence/REPRODUCE.md`](docs/evidence/REPRODUCE.md) | Command, seed, and checksum for each result |
| [`docs/evidence/README.md`](docs/evidence/README.md) | Rules for the evidence artifacts |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Single-VPS production deployment |

## Author

**Obietama Ilham Rafsanjani**

- GitHub: [github.com/obietamawork](https://github.com/obietamawork)
- LinkedIn: [linkedin.com/in/obietama-ilham-rafsanjani-53bba31b8](https://www.linkedin.com/in/obietama-ilham-rafsanjani-53bba31b8)
