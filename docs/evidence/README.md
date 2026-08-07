# Research Evidence Index

This is the only Markdown file that must be read inside `docs/evidence/`.
JSON, CSV, NDJSON, JUnit, and SBOM/scan files are immutable generated evidence,
not project documentation.

To regenerate or verify any table below from a clean checkout, see
`REPRODUCE.md` — one entry command per table, pinned environment/model,
seeds where applicable, and a SHA-256 checksum per canonical artifact.

## Primary Artifacts

| Evidence | Canonical artifact |
| --- | --- |
| Backend IDS | `backend-massive-comparison/backend-massive-results_20260722_043433.json` |
| Confidence intervals/dedup | `paper-metrics/ids-paper-metrics_20260722_044919.json` |
| Primary LLM | `llm-classification/taxonomy-v4-1000/llm-classification-summary_20260729_003643.json` |
| LLM error analysis | `llm-classification/taxonomy-v4-1000/error-analysis/llm-error-analysis_20260729_003751.json` |
| Poisoned-log resilience | `poisoned-log-resilience/poisoned-log-resilience-summary_20260722_064532.json` |
| External validation | `external-validation/modsec-advlearn-context-matched/modsec-advlearn-backend_20260729_023729.json` |
| Implementation ablation | `ablation-study/implementation-level/ids-feature-ablation-final_20260729_031916.json` |
| Equal-N model comparison | `model-sensitivity/model-sensitivity-equal-n-comparison_20260729_053613.json` |
| ASVS inventory | latest JSON/CSV under `asvs-5-traceability/` |
| Exceptional conditions | latest JSON/JUnit under `exceptional-conditions/` |
| Supply chain | `supply-chain-modernization/` SBOMs, Trivy reports, and remediation ledger |

## Rules

- Never store API keys, tokens, student data, production logs, or identifiable
  telemetry here.
- Record sample size, timestamp, script, model/configuration, counting method,
  and failure policy.
- Backend detection must be counted from IDS storage and
  `details.occurrence_count`, never inferred from status codes alone.
- Direct model comparison requires the same corpus, ordering, prompt/taxonomy,
  cache isolation, parser policy, and sample size.
- A generated Markdown rendering is disposable when the JSON/CSV source and
  consolidated result in `docs/RESEARCH.md` exist.
- Keep only final or scientifically meaningful negative evidence. Failed
  partial runs and repeated smoke snapshots are scratch data.

## Claim Boundary

Controlled local results do not prove arbitrary Internet performance,
production security, ASVS compliance, model universality, or deployment at the
school. Any manuscript claim must preserve the limitations in
`docs/RESEARCH.md`.
