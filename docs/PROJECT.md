# Project Guide

## Product Scope

Gurita LMS serves four roles:

- administrators manage users, school structure, courses, and system data;
- teachers create learning content, quizzes, assignments, and reviews;
- students enroll, learn, submit work, and complete assessments;
- auditors inspect IDS alerts, security logs, sessions, and mitigation records.

The IDS Center is the primary research feature. AI learning assistance is
supporting functionality and must fail gracefully when its provider is
unavailable.

## Architecture

| Component | Responsibility | Trust boundary |
| --- | --- | --- |
| React frontend | Role-specific UI and API client | Treat browser state and input as untrusted |
| Laravel API | Authentication, authorization, LMS workflows, deterministic IDS, audit trail | Runtime authority |
| FastAPI service | LLM gateway, classification, and advisory responses | Untrusted provider output |
| PostgreSQL | Application, audit, IDS, and research state | Private network only |
| Redis | Cache, queue, rate limiting, and AI cache | Private network only |
| Queue/scheduler | Background jobs and retention tasks | Same policy as backend |
| Nginx/Traefik | Static/API serving, routing, and TLS | Only public edge |

The active API prefix is `/api/v1`. Selected `/audit/*` compatibility aliases
remain deprecated until all clients and smoke checks confirm removal is safe.

## Repository Map

```text
ai-service/             FastAPI AI service
backend/                Laravel application and automated tests
frontend/               React application
docker/                 Runtime image configuration
scripts/                Smoke, research, and evidence builders
docs/evidence/          Machine-readable research evidence
docker-compose.yml      Local development stack
docker-compose.prod.yml VPS production stack
```

`external-datasets/`, `graphify-out/`, `backups/`, and `tmp/` are local
research/runtime data and are not part of the public source release unless
explicitly curated.

## Local Development

Prerequisites are Docker Desktop, Docker Compose, PowerShell, and an optional
OpenRouter key for live AI output.

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
docker compose up -d --build
docker compose exec -T backend php artisan migrate --seed
```

The root `.env` supplies Compose variables. `backend/.env` supplies Laravel
development settings. Both are local-only.

The local backend keeps OPcache timestamp validation disabled because checking
every PHP file over a Docker Desktop Windows bind mount added several seconds
to every request. After PHP/controller/configuration changes, run
`docker compose restart backend` to clear cached bytecode. The frontend is a
static Nginx image: after frontend changes, run `docker compose build frontend`
followed by `docker compose up -d --force-recreate frontend`. A hard browser
refresh then loads the newly hashed asset bundle.

Common endpoints:

| Service | Local URL |
| --- | --- |
| App (Traefik, frontend + `/api`) | `http://localhost` |
| Mailpit | `http://localhost:8025` |

Always browse the app via `http://localhost` (Traefik), not
`http://localhost:5173` or `http://localhost:8000` directly. The auth cookie
is issued same-origin through Traefik's routing (`/` to frontend, `/api` to
backend, mirroring production's single-domain setup); hitting the frontend or
backend container ports directly makes the browser treat them as different
origins and login will not work. The direct container ports remain reachable
for debugging (e.g. checking backend logs or the frontend build output) but
are not where you sign in.

## Academic Data Model

The active SMK Negeri 1 Sragen structure is limited to six concentrations:
AKL, MPLB, PM, TKJT, DKV, and BSN. Historical concentration and classroom rows
may remain inactive so existing foreign keys and research/audit records are not
destroyed. Grade levels are X, XI, and XII. A classroom stores the compact name
used by course cards (`TKJT 1`) and the derived full name used by management
screens (`X TKJT 1`). Room location is not part of the classroom model.
Grade and concentration counters represent active classrooms in the active
academic year, not archived or historical rows. Creating a classroom whose
same composite key exists in an archived row reactivates that row instead of
surfacing a database uniqueness error.

Student administration is separate from the general account directory. Imports
accept Excel (`.xlsx`/`.xls`) and comma- or semicolon-delimited CSV. The
normalized contract is:

```text
no_absen,nis,nama,tingkat,kelas,konsentrasi_keahlian,email
```

`email` is optional. Missing email addresses use `NIS@STUDENT_EMAIL_DOMAIN`.
The local smart mapper also recognizes school attendance workbooks containing
`NO.`, `NIS`, and `NAMA SISWA`, derives academic fields from text such as
`KELAS XI TKJT 1`, and matches either a concentration code or its full name.
Admins preview mapped rows and database conflicts before persistence. Student
identifiers and names are not sent to an external AI provider during mapping.
Every accepted row creates the user, student profile, and current academic-year
class membership in one transaction. Initial credentials are randomised,
returned once for private distribution, automatically downloaded as CSV by the
admin UI, and require a password change. Admins can also create, edit, graduate,
and archive individual students. Graduation can be applied to one student or
an active classroom batch; archival uses soft deletion so learning history is
retained.

Teacher administration currently stores name, email, active status, and a
temporary subject-name list in `teacher_profiles.expertise`. This is
implemented but intentionally partial: a normalized curriculum/subject catalog
and formal teacher-subject-class assignments remain future work. The Review
Center includes a gradebook view whose assessment columns follow course modules.
Teachers can be created, edited, and archived. Archived teachers remain
attributable on historical courses. The general account directory is a separate
screen for creating and managing admin and auditor accounts.
The directory supports multi-select batch activation, deactivation, blocking,
and archival; self-archival is rejected by the API.

Department, grade-level, classroom, and non-active academic-year removal is an
archive operation. Referenced academic structure is deactivated instead of
physically deleted. The active academic year cannot be archived, and date ranges
are validated before create or update. Destructive UI actions use controlled
confirmation dialogs and refresh data in place rather than reloading the page.

Academic-year promotion is a manual preview-and-execute workflow. It creates a
new `classroom_students` record in the target year and marks the source record
as moved; it does not rewrite old courses, enrollments, submissions, attempts,
or progress. XII students are marked graduated. This preserves the student's
historical work while `student_profiles.classroom_id` points to the current
class. Completed enrollments expose their first lesson so the student can use
`Pelajari Kembali`; 100% progress is not treated as a disabled course.

Course removal is an archive operation backed by soft deletion, including for
courses that already have enrollments or assessment history. Changing a
course's assigned classrooms reconciles its active roster: members of the new
classrooms are enrolled or reactivated, while students outside the selection
are marked cancelled. Their enrollment row, progress, completion timestamp,
submissions, and quiz attempts remain available as historical evidence.

Lesson assignments have a database-enforced one-to-one relation with lessons.
The deduplication migration preserves the newest per-student submission data
and attached-file metadata before adding the unique constraint. Student and
teacher views therefore resolve the same submission record; an empty score is
displayed as `Belum dinilai` until the teacher grades it.

## Verification

Run checks proportionate to the change:

```powershell
docker compose exec -T backend php artisan test
docker compose build frontend
docker compose exec -T backend php -l routes/api.php
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/smoke-test.ps1 -ClearCache
```

Focused suites:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/lms-functional-smoke.ps1 -ClearCache
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/lms-media-review-smoke.ps1 -ClearCache
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/lms-quiz-secure-smoke.ps1 -ClearCache
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/test-ids-ai-insight-fallback.ps1
```

Research scripts under `scripts/` are retained because they reproduce reported
IDS evidence. Do not delete them merely because they resemble one-off tests.

## Development Rules

- Keep controller ownership and role middleware checks intact.
- Do not hardcode credentials, model names, or host-specific URLs.
- Keep AI responses advisory and deterministic fallback available.
- Do not run `migrate:fresh`, evidence truncation scripts, or destructive
  walkthroughs against production data.
- New migrations must preserve audit/security data unless a documented,
  tested migration requires otherwise.
- Production must use `docker-compose.prod.yml`; the default Compose file is a
  bind-mounted development environment.

## Current Engineering Gaps

- Frontend lint passes with zero errors and 36 warnings (down from 96 as of
  2026-08-07; remaining warnings are react-hooks/exhaustive-deps left
  unresolved deliberately, and shadcn/ui react-refresh structural warnings).
- Frontend unit/integration test suite exists (vitest + Testing Library, 23
  tests as of 2026-08-07) but only covers the auth/session flow and route
  guarding; most components and pages remain untested.
- Some unused frontend service helpers retain deprecated or unsupported API
  shapes and should be removed or covered before reuse.
- The AI service audit TODO must either forward authoritative events to Laravel
  or explicitly remain secondary to Laravel audit logging.
- Full role-based black-box execution completed 2026-08-07 (61/61 cases, see
  `docs/uji/hasil/uji-blackbox_2026-08-07.md`); re-run after each significant
  feature change rather than treating it as permanently done.
- Teacher subjects are not yet normalized into a curriculum catalog with
  explicit teacher-subject-class assignments.
- Academic-year promotion is manually triggered; scheduling, rollback, and a
  signed promotion report remain operational gaps.
