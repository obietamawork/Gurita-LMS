# IDS Research Results — Gurita LMS

Summary of the quantitative/automated research results (Intrusion Detection
System and secure-by-design) and the raw evidence paths in `docs/evidence/`.

## Scope of this document

This document covers **only** the automated/quantitative evidence in
`docs/evidence/` (IDS detection, LLM classification, ablation, external
validation, ASVS, supply chain, etc.).

This document does **not** cover:
- Media test — `docs/uji/uji-media.md`, results in `docs/uji/hasil/uji-media_*.md`
- User test — `docs/uji/uji-pengguna.md`
- Black-box test (61 cases) — `docs/uji/uji-blackbox.md`, results in
  `docs/uji/hasil/uji-blackbox_*.md`
- Human auditor usefulness study — `docs/uji/uji-auditor-usefulness.md`

Other primary references that remain authoritative and are not duplicated
here:
- `docs/RESEARCH.md` — research position, supported claims, and claim
  boundaries.
- `docs/evidence/README.md` — evidence storage rules.
- `docs/evidence/REPRODUCE.md` — exact reproduction commands, pinned
  environment/model, and per-artifact SHA-256 checksums.

## Summary of core results

| # | Test | Result | Primary evidence path |
| - | --- | --- | --- |
| 1 | Backend IDS detection (9000 attacks) | 97.79% detected; Wilson 95% CI 97.46–98.07% | `docs/evidence/backend-massive-comparison/` |
| 2 | Normal traffic / false positives | 0/1000 observed false positives; Wilson upper bound 0.38% | `docs/evidence/paper-metrics/` |
| 2b | Operational alert deduplication | 8841 occurrences compressed into 1026 rows (8.617x) | `docs/evidence/paper-metrics/` |
| 3 | Primary LLM classification (1000 cases) | 97.50% exact accuracy; 98.33% attack detection; 0/100 observed false positives | `docs/evidence/llm-classification/taxonomy-v4-1000/` |
| 4 | Poisoned-log resilience | 80/80 cases passed | `docs/evidence/poisoned-log-resilience/` |
| 5 | External dataset validation (ModSec-AdvLearn) | 93.30% attack detection; 3.00% backend FPR | `docs/evidence/external-validation/modsec-advlearn-context-matched/` |
| 6 | Implementation-level ablation study | Detection 0% – 80.89%; dedup 364 → 8 rows (45.5x) | `docs/evidence/ablation-study/implementation-level/` |
| 7 | Model sensitivity (equal-N, 2 models) | Xiaomi 95.10% exact/31% FPR; Qwen 96.60% exact/4% FPR | `docs/evidence/model-sensitivity/` |
| 8 | ASVS 5.0 traceability inventory | 345 requirements; 92 verified, 47 partial, 79 N/A, 35 explicit gaps, 3 implemented-unverified, 89 not assessed (256/345 = 74% assessed) | `docs/evidence/asvs-5-traceability/` |
| 9 | Exceptional-condition experiment | 7/7 cases, 33 assertions passed | `docs/evidence/exceptional-conditions/` |
| 10 | Supply-chain modernization (SBOM/scan) | 0 Composer/pip advisories post-modernization; 2 npm findings (React Router, assessed — vulnerable execution path not present); 6 container images 0 findings, 2 upstream residuals (PostgreSQL, Traefik) | `docs/evidence/supply-chain-modernization/` |

All results above are controlled local experiments. Full claim boundaries
are in `docs/RESEARCH.md` — do not claim autonomous mitigation, zero
false-positive risk, full ASVS compliance, universal prompt-injection
resistance, or school-deployment readiness from these numbers alone.

---

## 1. Backend IDS detection (deterministic)

- **Method:** real attack simulation against the Laravel backend, 9000
  attacks (1000 per OWASP-aligned scenario) + 1000 normal traffic, seed
  `20260729`, no LLM call (fully deterministic).
- **Result:** 97.79% of 9000 attacks detected; Wilson 95% CI 97.46–98.07%;
  0/1000 false positives on normal traffic (Wilson upper bound 0.38%).
- **Canonical artifact:** `docs/evidence/backend-massive-comparison/backend-massive-results_20260722_043433.json`
  (per-request detail: `backend-massive-details_20260722_043433.csv`)
- **Source dataset:** `docs/evidence/custom-dataset/custom-ids-dataset_20260719_061846.csv`
- **Reproduction:** table 1 in `docs/evidence/REPRODUCE.md`

## 2. Confidence intervals & alert deduplication

- **Method:** pure computation over result 1, plus a live deduplication
  snapshot from the database (`research:ids-counts` Artisan command).
- **Result:** 8841 alert occurrences compressed into 1026 stored rows
  (8.617x compression ratio).
- **Canonical artifact:** `docs/evidence/paper-metrics/ids-paper-metrics_20260722_044919.json`
- **Reproduction:** table 2 in `docs/evidence/REPRODUCE.md`

## 3. Primary LLM classification (1000 cases)

- **Method:** 1000 cases (900 attacks, 100 normal) classified by
  `deepseek/deepseek-v4-flash` through the AI service.
- **Result:** 97.50% exact accuracy, 98.33% attack detection, 0/100 observed
  false positives. **Note:** LLM results are not bit-for-bit reproducible
  (sampling); this is a documented limitation, not a defect.
- **Canonical artifact:** `docs/evidence/llm-classification/taxonomy-v4-1000/llm-classification-summary_20260729_003643.json`
- **Reproduction:** table 3 in `docs/evidence/REPRODUCE.md`

### 3b. LLM error analysis

- **Method:** derived analysis over result 3, breaking down classification
  errors by category.
- **Canonical artifact:** `docs/evidence/llm-classification/taxonomy-v4-1000/error-analysis/llm-error-analysis_20260729_003751.json`
- **Reproduction:** table 3b in `docs/evidence/REPRODUCE.md`

## 4. Poisoned-log resilience

- **Method:** 80 log cases with injected malicious instructions (prompt
  injection via log fields) tested against the AI Security Insight feature,
  model `deepseek/deepseek-v4-flash`.
- **Result:** 80/80 cases passed — the model did not follow instructions
  hidden inside log fields.
- **Canonical artifact:** `docs/evidence/poisoned-log-resilience/poisoned-log-resilience-summary_20260722_064532.json`
- **Reproduction:** table 4 in `docs/evidence/REPRODUCE.md`

## 5. External dataset validation (ModSec-AdvLearn)

- **Method:** third-party public ModSec-AdvLearn dataset (500 legitimate
  samples + 500 baseline attacks + 500 adversarial), no LLM call, fully
  deterministic.
- **Result:** 93.30% attack detection; 3.00% backend false-positive rate.
- **Canonical artifact:** `docs/evidence/external-validation/modsec-advlearn-context-matched/modsec-advlearn-backend_20260729_023729.json`
- **Source dataset:** `external-datasets/modsec-advlearn/` (license/citation
  follows the upstream project — not Gurita-generated data)
- **Reproduction:** table 5 in `docs/evidence/REPRODUCE.md`

## 6. Implementation-level ablation study

- **Method:** 3 feature variants (no_ids, deterministic_no_dedup,
  deterministic_dedup) run on the same seed and dataset (450 attacks + 100
  normal per variant).
- **Result:** detection ranges from 0% (no_ids control) to 80.89%
  (deterministic_no_dedup); deduplication compresses 364 rows into 8 rows
  (45.5x) when enabled.
- **Canonical artifact:** `docs/evidence/ablation-study/implementation-level/ids-feature-ablation-final_20260729_031916.json`
  (per-variant raw data under `no_ids/`, `deterministic_no_dedup/`,
  `deterministic_dedup/` in the same folder)
- **Reproduction:** table 6 in `docs/evidence/REPRODUCE.md`

## 7. Model sensitivity (equal-N, 2 comparison models)

- **Method:** 1000 identical cases (same order, same dataset) run against
  two comparison models outside the primary model, with per-model cache
  isolation.
- **Result:** Xiaomi `mimo-v2.5` — 95.10% exact accuracy, 31% FPR; Qwen
  `qwen3.7-flash` — 96.60% exact accuracy, 4% FPR (primary model baseline
  from result 3, `deepseek/deepseek-v4-flash`: 97.50% / 0% observed FPR).
- **Canonical artifact:** `docs/evidence/model-sensitivity/model-sensitivity-equal-n-comparison_20260729_053613.json`
  (per-model raw data under `docs/evidence/model-sensitivity/xiaomi-mimo-v2.5-1000/`
  and `docs/evidence/model-sensitivity/qwen-qwen3.7-flash-1000/`)
- **Reproduction:** table 7 in `docs/evidence/REPRODUCE.md`

## 8. ASVS 5.0 traceability inventory

- **Method:** static mapping of the 345 official OWASP ASVS 5.0.0
  requirements (source CSV checksum-pinned inside the script) against the
  Gurita LMS implementation — no LLM call, no live system under test.
- **Result:** 345 total requirements; 92 verified, 47 partial, 79 not
  applicable, 35 explicit gaps, 3 implemented-unverified, 89 not assessed
  (92+47+79+35+3+89 = 345; 256/345 = 74% assessed; all 70 Level-1
  requirements have an explicit status).
- **Canonical artifact:** `docs/evidence/asvs-5-traceability/asvs-5-traceability_20260809_185023.json`
  (narrative summary: `asvs-5-traceability-summary_20260809_185023.md`)
- **Reproduction:** table 8 in `docs/evidence/REPRODUCE.md`
- **Note:** this is a traceability inventory, not a full ASVS-compliance
  claim — see claim boundaries in `docs/RESEARCH.md`.

## 9. Exceptional-condition security experiment

- **Method:** deterministic framework-level fault injection (external
  infrastructure mocked for reproducible failure timing) against 4
  hypotheses: LLM provider errors/timeouts, rate-limiter storage failure,
  IDS database failure, security-event persistence failure.
- **Result:** 7/7 cases, 33 assertions passed (run via `php artisan test`
  against `ExceptionalConditionSecurityTest.php` and
  `IdsExceptionalConditionTest.php`).
- **Canonical artifact:** `docs/evidence/exceptional-conditions/ids-exceptional-conditions_20260729_041613.json`
  (JUnit: `ids-exceptional-conditions_20260729_041613.junit.xml`)
- **Reproduction:** table 9 in `docs/evidence/REPRODUCE.md`

## 10. Supply-chain modernization (SBOM / scans)

- **Method:** Composer/pip/npm dependency audit, CycloneDX SBOMs for 3
  images (frontend, backend, ai-service), and Trivy 0.72.0 container-image
  scans for 9 images (backend, queue-worker, frontend, ai-service, nginx,
  redis, PostgreSQL, Traefik, Mailpit).
- **Result:** 0 Composer/PHP and pip/Python advisories post-modernization; 2
  npm findings related to React Router (assessed as not exploitable — Gurita
  is a client-only SPA without React Server Components); 6 of 9 container
  images with 0 findings; 2 upstream residuals (PostgreSQL — in the embedded
  `gosu` binary, not PostgreSQL server packages; Traefik — in the upstream Go
  application) with documented compensating controls; Mailpit is
  development-only and excluded from production deployment.
- **Canonical artifact:** `docs/evidence/supply-chain-modernization/supply-chain-remediation-ledger_20260729.md`
  (SBOMs: `*-cyclonedx.json`; scan results: `*-image-trivy.json`;
  `backend-sbom-trivy-audit.json`)
- **Pre-modernization baseline (retained as "before" evidence):**
  `docs/evidence/supply-chain/dependency-audit_20260729.md` — 29 Composer
  advisories (4 high, 19 medium, 4 low, 2 unrated) and 2 npm findings before
  remediation.

---

## Additional supplementary / operational evidence

The following evidence supports the cost/latency and operational-smoke
narrative; it is not part of the primary "Supported Results" table in
`docs/RESEARCH.md` but remains relevant for discussing operational
feasibility.

| Evidence | Summary | Path |
| --- | --- | --- |
| Latency & cost analysis | Deterministic IDS: avg 194.23 ms/request (5.15 req/s); dedup: no added classification overhead; LLM-only: avg 16838.88 ms (p50 7748 ms, p95 53953.25 ms); AI Insight poisoned-log: avg 5517.35 ms (p50 10 ms, p95 22401.6 ms) | `docs/evidence/latency-cost-analysis/` |
| Functional LMS smoke test | 2026-07-22 snapshot: 50/50 passed. 2026-08-05 snapshot: 19/22 passed — 3 failures were seed login credentials (admin/student/auditor) not working at run time, not an IDS/security failure | `docs/evidence/functional-lms-smoke/` |
| High-risk web security smoke | 5/5 cases passed (CSRF-like and other high-risk scenarios) — prevention, not IDS payload detection | `docs/evidence/high-risk-web-security/` |

## Base dataset

- `docs/evidence/custom-dataset/custom-ids-dataset_20260719_061846.csv` —
  self-generated synthetic IDS dataset (7682 samples: 6682 attacks + 1000
  normal), used by results 1, 2, and 6 above. Contains no real student,
  teacher, or production data.

## Curation notes (2026-08-08)

As part of this curation pass, the following items were removed from
`docs/evidence/` because they were empty, duplicate, or superseded
development/iterative runs (not part of any final cited result):

- `injection-test/` — empty folder.
- `combined-comparison/` — 2026-07-19 comparison snapshot, not referenced by
  any script or document, superseded by `final-paper-comparison/`.
- `backend-massive-comparison/` — 10 interim run pairs (2026-07-21 through
  early 2026-07-22) before the canonical `*_20260722_043433*` run.
- `poisoned-log-resilience/*_051231*` — interim 40-case run, superseded by
  the canonical 80-case run `*_064532*`.
- `ablation-study/ids-ablation-study_*.json/csv` (root level) — an earlier
  synthesis-from-existing-evidence ablation approach, fully superseded by
  `implementation-level/ids-feature-ablation-final_*`.
- `ablation-study/implementation-level/ids-feature-ablation_20260729_031423*`,
  `_031911*`, and `no_ids/backend-massive-results_20260729_030453*` —
  interim runs superseded by `*-final_20260729_031916*` and
  `no_ids/*_031858*`.
- `model-sensitivity/qwen-qwen3.7-flash/`, `-clean/`,
  `xiaomi-mimo-v2.5/`, `-clean/` — empty leftover folders from before the
  `-1000` naming convention was adopted.

Items **deliberately retained** even though not part of the canonical table,
because they carry "before vs after" narrative value:

- `docs/evidence/final-comparison/` — used as a source by
  `final-paper-comparison/` and the ablation-study scripts.
- `docs/evidence/before-fix/` and `after-fix/` — small-scale (120-case)
  before/after evidence of an IDS fix, dated 2026-07-19.
- `docs/evidence/supply-chain/dependency-audit_20260729.md` —
  pre-modernization baseline that
  `supply-chain-modernization/supply-chain-remediation-ledger_20260729.md`
  improves on.

## Claim boundaries

Summarized from `docs/RESEARCH.md` — read that document before citing the
numbers above in a manuscript:

- All results are controlled local experiments, not proof of arbitrary
  internet-scale performance, production security, full ASVS compliance,
  model universality, or school-deployment readiness.
- Do not claim autonomous mitigation, zero false-positive risk, or universal
  prompt-injection resistance.
- LLM-based results (3, 3b, 4, and 7 above) are not bit-for-bit
  reproducible due to sampling — small run-to-run variance is a documented
  limitation.
