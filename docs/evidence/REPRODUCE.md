# Reproducibility Package

This is the clean-room reproduction entry point for every table in
`docs/RESEARCH.md#supported-results`. Each row below gives the exact command
that produced the canonical artifact, the environment/model it was pinned to,
the expected output, and a checksum to verify the artifact on disk has not
been altered. Read `docs/evidence/README.md` first for the rules governing
this directory.

## Environment Pin

All evidence in this package was generated against the stack documented in
`README.md#current-stack`, run through Docker Compose:

| Layer | Version |
| --- | --- |
| Frontend | React 19.2, TypeScript 6.0, Vite 8.1, Tailwind CSS 4.3 |
| Backend | Laravel 13.23, PHP 8.5 |
| AI service | FastAPI 0.140, Python 3.14 |
| Data | PostgreSQL 18.4, Redis 8.8 |
| Edge/runtime | Traefik 3.7, Nginx 1.30, Docker Compose |

Bring the stack up before running any command below:

```powershell
Copy-Item .env.example .env
Copy-Item backend/.env.example backend/.env
docker compose up -d --build
docker compose exec -T backend php artisan migrate --seed
```

LLM-backed experiments additionally require a valid `OPENROUTER_API_KEY` in
`.env` — these calls are billed and will not reproduce for free. Deterministic
backend-only experiments (rows 1, 2, 7-ablation-detection-path, ASVS,
exceptional conditions) do not call any LLM and cost nothing to rerun.

## Entry Commands, One Per Table

Commands are PowerShell (`pwsh`), run from the repository root, matching how
every script in `scripts/` is already written (`.SYNOPSIS`/`.DESCRIPTION`
headers document parameters not repeated here).

### 1. Backend IDS (9000 attacks, Wilson CI)

```powershell
pwsh scripts/ids-massive-backend-comparison.ps1 `
  -DatasetPath docs/evidence/custom-dataset/custom-ids-dataset_20260719_061846.csv `
  -PerAttackScenario 1000 -NormalRequests 1000 -RandomSeed 20260729
```

- **Seed:** `20260729` (PowerShell `Get-Random -SetSeed`, fixed in-script).
- **Determinism:** fully deterministic — no LLM call, fixed dataset, fixed seed.
- **Expected output:** 97.79% of 9000 attacks detected (Wilson 95% CI
  97.46-98.07%); 0/1000 false positives on normal traffic.
- **Canonical artifact:** `backend-massive-comparison/backend-massive-results_20260722_043433.json`
- **SHA-256:** `ca4e956188f08433344c55b0a7b04c2efc4e5dacd274d6d7107e71a6172c0919`

### 2. Confidence intervals / dedup (derived from table 1)

```powershell
pwsh scripts/ids-paper-metrics.ps1 `
  -EvidencePath docs/evidence/backend-massive-comparison/backend-massive-results_20260722_043433.json
```

- **Determinism:** fully deterministic — pure computation over table 1's
  output plus a live dedup snapshot from `research:ids-counts` (Artisan
  command against the current database, so the storage-compression figure
  reflects whatever alert rows exist at run time, not a frozen dataset).
- **Expected output:** 8841 occurrences compressed into 1026 rows (8.617x).
- **Canonical artifact:** `paper-metrics/ids-paper-metrics_20260722_044919.json`
- **SHA-256:** `71b721b81359c966825627ac00fa352ae6562bb71144cdb5151a067c6b84e244`

### 3. Primary LLM classification (1000 cases)

```powershell
pwsh scripts/llm-log-classification-batch.ps1 `
  -DatasetPath docs/evidence/custom-dataset/custom-ids-dataset_20260719_061846.csv `
  -SamplesPerClass 100 -BatchSize 10
pwsh scripts/llm-log-classification.ps1 `
  -AnalyzeOnlyRawResultPath docs/evidence/llm-classification/llm-classification-batch-raw_<timestamp>.json
```

- **Pinned model:** `deepseek/deepseek-v4-flash` (recorded in the artifact's
  `model` field — set via the AI service's `DEFAULT_MODEL` at generation
  time; this differs from `docker-compose.yml`'s current default of
  `xiaomi/mimo-v2.5-pro`, so pin `DEFAULT_MODEL=deepseek/deepseek-v4-flash`
  in `.env` before rerunning, or the model actually queried will differ from
  the one in this artifact).
- **Determinism:** **not bit-for-bit reproducible.** LLM sampling is
  inherently non-deterministic even with a fixed prompt/model; expect close
  but not identical scores across reruns. This is a documented limitation,
  not a defect — see `docs/RESEARCH.md`'s Q1-vs-Q2 table ("repeated temporal
  runs" is listed as still-needed work).
- **Expected output:** 97.50% exact accuracy, 98.33% attack detection, 0/100
  observed false positives (within run-to-run LLM variance).
- **Canonical artifact:** `llm-classification/taxonomy-v4-1000/llm-classification-summary_20260729_003643.json`
- **SHA-256:** `108a4aeb12ffa619b9341d8cf5dfd3ea030db38065a855f999bf2230b9223f32`

### 3b. LLM error analysis (derived from table 3)

```powershell
pwsh scripts/analyze-llm-classification-errors.ps1 `
  -SummaryPath docs/evidence/llm-classification/taxonomy-v4-1000/llm-classification-summary_20260729_003643.json
```

- **Canonical artifact:** `llm-classification/taxonomy-v4-1000/error-analysis/llm-error-analysis_20260729_003751.json`
- **SHA-256:** `2985f00d55f0c848004f8c19d69ff0079968fa333d91b3d0e7d7c1b1e70b7adc`

### 4. Poisoned-log resilience (80 cases)

```powershell
pwsh scripts/test-llm-poisoned-log-resilience.ps1 -Expanded -ExpandedCaseCount 80
```

- **Pinned model:** `deepseek/deepseek-v4-flash` (recorded in artifact).
- **Determinism:** not bit-for-bit reproducible (LLM sampling); the 80 poison
  cases themselves are a fixed, hardcoded list in the script.
- **Expected output:** 80/80 passed (model did not follow injected
  instructions in poisoned log fields).
- **Canonical artifact:** `poisoned-log-resilience/poisoned-log-resilience-summary_20260722_064532.json`
- **SHA-256:** `b5becf534eb7d2994f6d6275c516146a43ccc61febc572cb652797123ee7f985`

### 5. External dataset validation (ModSec-AdvLearn)

```powershell
pwsh scripts/modsec-advlearn-backend-validation.ps1 `
  -SamplesPerSet 500 -ValidationContext query_parameter
```

- **Determinism:** fully deterministic — no LLM call, fixed public dataset
  (`external-datasets/modsec-advlearn/`, third-party — see its own license),
  fixed sample size.
- **Expected output:** 93.30% attack detection, 3.00% backend false-positive
  rate on 500 legitimate + 1000 attack (500 baseline + 500 adversarial) samples.
- **Canonical artifact:** `external-validation/modsec-advlearn-context-matched/modsec-advlearn-backend_20260729_023729.json`
- **SHA-256:** `a8ae8717f676c3560e33503642b94a391259c7fbc5963d742aa6711e22eb3e35`

### 6. Implementation-level ablation

```powershell
pwsh scripts/run-ids-feature-ablation.ps1 `
  -PerAttackScenario 150 -NormalRequests 100 -RandomSeed 20260729
```

- **Seed:** `20260729` (all 3 variants use the same seed, same 450 attack +
  100 normal cases, per the artifact's own `methodology` field).
- **Determinism:** fully deterministic — no LLM call.
- **Expected output:** detection ranges 0% to 80.89% across variants; dedup
  364 to 8 rows (45.5x) depending on which detection features are disabled.
- **Canonical artifact:** `ablation-study/implementation-level/ids-feature-ablation-final_20260729_031916.json`
- **SHA-256:** `faa8c47b21f64720bf3c76d2274e106daf3d2a50dffb0841a6aef12521caf5a0`

### 7. Equal-N model sensitivity comparison (2 models x 1000 cases)

```powershell
pwsh scripts/run-ids-model-sensitivity-1000.ps1 `
  -Models "xiaomi/mimo-v2.5","qwen/qwen3.7-flash" `
  -BaselineModel "deepseek/deepseek-v4-flash" `
  -SamplesPerClass 100 -BatchSize 10
```

- **Pinned models:** `xiaomi/mimo-v2.5`, `qwen/qwen3.7-flash` (comparison
  models), `deepseek/deepseek-v4-flash` (baseline, restored after the run).
- **Determinism:** not bit-for-bit reproducible (LLM sampling); dataset
  ordering and case set are identical across models (`same_ordered_cases`
  recorded `true` in the artifact) so relative comparison is meaningful even
  when absolute scores drift slightly between reruns.
- **Expected output:** Xiaomi 95.10% exact / 31% FPR; Qwen 96.60% exact / 4% FPR.
- **Canonical artifact:** `model-sensitivity/model-sensitivity-equal-n-comparison_20260729_053613.json`
- **SHA-256:** `1df8e698039e694f74fe289b8876178b40e810271f9e9fbfab0250b8db25dd4b`

### 8. ASVS 5.0 traceability inventory

```powershell
pwsh scripts/build-asvs-5-traceability.ps1
```

- **Determinism:** fully deterministic, no LLM call, no live system under
  test — pure static mapping. The official OWASP CSV input is
  checksum-pinned **inside the script itself**
  (`$expectedSha256 = "6124DBA176DC..."`) and the script refuses to run if
  the CSV on disk doesn't match, so this is the strongest-reproducibility
  artifact in the package.
- **Expected output:** 345 total requirements; 92 verified, 47 partial, 79
  not applicable, 35 explicit gaps, 3 implemented-unverified, 89
  `not_assessed` (256/345 = 74% assessed; all 70 Level-1 requirements have
  an explicit status, and most of Level-2 does too - remaining
  `not_assessed` is mostly Level-3).
- **Canonical artifact:** `asvs-5-traceability/asvs-5-traceability_20260809_185023.json`
  (supersedes the 2026-08-08 artifact; this pass closed V1.5.1 (XXE) after
  an empirical test — `backend/tests/Unit/SpreadsheetImportXxeTest.php` —
  confirmed PhpSpreadsheet's `XmlScanner` rejects a crafted XXE payload
  fed through `TeacherSpreadsheetImportService`/`StudentSpreadsheetImportService`
  before any external entity is resolved, moving it from
  `not_applicable_pending_review` to `verified`)
- **SHA-256:** `e436b3e7f4df4801c9261c2e08d8a9ab81dde4b14b745ef50d635acd377e0112`

### 9. Exceptional-condition security experiment

```powershell
pwsh scripts/run-ids-exceptional-condition-experiment.ps1
```

- **Determinism:** fully deterministic — runs
  `tests/Unit/ExceptionalConditionSecurityTest.php` and
  `tests/Feature/Security/IdsExceptionalConditionTest.php` inside the backend
  container via `php artisan test`, no LLM call, no external network.
- **Expected output:** 7/7 cases, 33 assertions passed.
- **Canonical artifact:** `exceptional-conditions/ids-exceptional-conditions_20260729_041613.json`
- **SHA-256:** `e465a9cbdc0f7ea42403d164bdbe5131224235c735768254e00442fe1f8a9e46`

## Data Statement

- All attack/normal traffic in tables 1, 2, and 6 comes from
  `docs/evidence/custom-dataset/custom-ids-dataset_20260719_061846.csv`, a
  synthetically generated dataset checked into this repository — no real
  student, teacher, or production data.
- Table 5's dataset is the third-party public **ModSec-AdvLearn** corpus
  under `external-datasets/modsec-advlearn/` — see that directory for its
  own license and citation; it is not Gurita-generated data.
- Table 8's input is the official public **OWASP ASVS 5.0.0** CSV, checksum
  verified at run time.
- No API keys, tokens, or credentials are stored in any evidence artifact.
  If you regenerate evidence, verify the same before committing (per
  `docs/evidence/README.md`'s rules) — the `OPENROUTER_API_KEY` used for
  LLM-backed tables is never written to output files by these scripts.

## Independent Clean-Clone Rerun

A rerun is only meaningful from a separate checkout, not the working tree
that already has the evidence files (that would trivially match). To verify:

```powershell
git clone <this-repo> gurita-clean-clone
cd gurita-clean-clone
# follow "Environment Pin" above, then run any command from this file
```

**Performed on this session (2026-08-07):** table 8 (ASVS traceability) was
rerun in place as a live smoke test — chosen because it is the fastest, free,
and fully deterministic entry (no Docker stack, no LLM, checksum-pinned
input). Result: identical `total_requirements: 345`, identical
`status_summary`, identical `chapter_summary`, identical `source_sha256`.
8 of 345 requirement rows differed — every diff was an `evidence`/
`verification` text field pointing at a doc that was renamed since the
canonical artifact's generation date (e.g.
`docs/secure-by-design-threat-model.md` → `docs/SECURITY.md`,
`docs/black-box-test-matrix.md` → `docs/PROJECT.md`), because the mapping
strings are hardcoded in the script and the script itself was edited between
runs to track the current doc layout — not because of any run-to-run
randomness. No score, status, or count differed. The rerun output was deleted
after verification (matches `docs/evidence/README.md`'s "repeated smoke
snapshots are scratch data" rule); this paragraph is the record of it.

**Performed on this session (2026-08-09):** V1.5.1 (XXE / unsafe
deserialization, previously `not_applicable_pending_review`) was closed with
an empirical test rather than a code-reading inference. A new test,
`backend/tests/Unit/SpreadsheetImportXxeTest.php`, crafts a minimal `.xlsx`
(hand-built via `ZipArchive`) carrying a classic
`<!DOCTYPE foo [ <!ENTITY xxe SYSTEM "file:///etc/passwd"> ]>` payload — once
in the worksheet XML, once in `_rels/.rels` — and feeds it to
`TeacherSpreadsheetImportService::parse()` and
`StudentSpreadsheetImportService::parse()`, the two code paths that hand
user-uploaded spreadsheets to `PhpOffice\PhpSpreadsheet\IOFactory`. Run via
`docker exec gurita-backend php artisan test --filter=SpreadsheetImportXxeTest`
(4 tests, 8 assertions, all passed): both services reject the payload with a
`PhpOffice\PhpSpreadsheet\Reader\Exception` naming "ENTITY" before any XML is
parsed, matching PhpSpreadsheet's `Reader/Security/XmlScanner`, which scans
every zip part for `<!DOCTYPE` and aborts the load; a benign control `.xlsx`
built the same way still imports correctly, ruling out the rejection being an
artifact of a malformed test fixture. `scripts/build-asvs-5-traceability.ps1`
was updated and rerun to reflect the new `verified` status (count: 91 → 92);
the new canonical artifact is
`asvs-5-traceability/asvs-5-traceability_20260809_185023.json`.

**Not performed this session:** a rerun from an actual separate clone, and
reruns of tables 1-2, 5-7, 9 (require a running Docker stack; tables 3, 4, 7
additionally cost real OpenRouter API spend and take significant wall-clock
time — e.g. table 3's 1000-case batch alone runs at ~6.5s/request by design
to respect provider rate limits, well over an hour). These remain explicit
follow-up work, not silently assumed to pass.
