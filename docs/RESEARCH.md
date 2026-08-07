# Research and Publication Guide

## Research Position

The defensible paper angle is:

> Human-in-the-loop LLM-assisted intrusion detection for a secure-by-design
> vocational-school LMS.

The strongest contributions are limited to:

1. real-backend deterministic IDS evaluation under controlled OWASP-aligned
   traffic;
2. scalable alert deduplication with preserved occurrence counts;
3. advisory LLM classification/triage with model-sensitivity and poisoned-log
   evidence.

Do not claim autonomous mitigation, zero false-positive risk, ASVS compliance,
universal prompt-injection resistance, school deployment, or a synthetic
“hybrid accuracy” merged from different datasets.

## Supported Results

| Claim             | Result                                                            | Primary evidence                                                                                            |
| ----------------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Backend IDS       | 97.79% of 9000 attacks; Wilson 95% CI 97.46–98.07%                | `evidence/backend-massive-comparison/backend-massive-results_20260722_043433.json`                          |
| Normal traffic    | 0/1000 observed false positives; Wilson upper bound 0.38%         | `evidence/paper-metrics/ids-paper-metrics_20260722_044919.json`                                             |
| Operational dedup | 8841 occurrences in 1026 rows; 8.617x compression                 | same paper-metrics artifact                                                                                 |
| Primary LLM       | 97.50% exact accuracy; 98.33% attack detection; 0/100 observed FP | `evidence/llm-classification/taxonomy-v4-1000/llm-classification-summary_20260729_003643.json`              |
| Poisoned logs     | 80/80 tested cases passed                                         | `evidence/poisoned-log-resilience/poisoned-log-resilience-summary_20260722_064532.json`                     |
| External dataset  | 93.30% attack detection and 3.00% backend FPR                     | `evidence/external-validation/modsec-advlearn-context-matched/modsec-advlearn-backend_20260729_023729.json` |
| Ablation          | 0% to 80.89% detection; dedup 364 to 8 rows (45.5x)               | `evidence/ablation-study/implementation-level/ids-feature-ablation-final_20260729_031916.json`              |
| Equal-N models    | Xiaomi: 95.10% exact, 31% FPR; Qwen: 96.60% exact, 4% FPR         | `evidence/model-sensitivity/model-sensitivity-equal-n-comparison_20260729_053613.json`                      |

All results are controlled local experiments. Read `evidence/README.md` before
using them in a thesis or manuscript.

## Completed Batch 1–5

1. Implementation-level ablation: complete.
2. Cache-isolated equal-N two-model sensitivity on the same 1000 cases:
   complete.
3. Full 345-row ASVS 5.0 inventory: complete as traceability; verification
   remains partial.
4. Dependency modernization, three SBOMs, nine image scans, and remediation
   ledger: complete with recorded upstream residuals.
5. Exceptional-condition security experiment: 7/7 cases and 33 assertions
   passed.

## Q2 Versus Q1 Readiness

Q1/Q2 describe a journal's current percentile within a Scopus category, not a
guarantee about a manuscript. Verify the journal, category, year, and indexing
immediately before submission.

| Dimension               | Current                                                    | Q2-oriented minimum still needed                                  | Additional Q1-oriented bar                              |
| ----------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------- |
| IDS runtime evidence    | Strong local backend and one external dataset              | Freeze protocol, per-class errors, environment, and repeatability | Multi-environment independent replication               |
| Ablation/statistics     | Same-case implementation ablation; Wilson intervals        | Repeated runs, paired tests/effect sizes where valid              | Factorial interaction, power/calibration, robustness    |
| LLM evidence            | Primary plus two equal-N comparison models                 | Repeated temporal runs and full failure/cost record               | More model families/providers and Pareto analysis       |
| Human-in-the-loop value | Workflow exists; no participant evidence                   | Approved with/without-AI auditor study                            | Multi-site mixed-method longitudinal study              |
| Secure-by-design        | Threat mapping, ASVS inventory, SBOM/scan/failure evidence | Verify more high-risk ASVS controls and production settings       | Independent penetration/assurance review                |
| LMS validation          | Automated smoke exists                                     | Execute signed role matrix, expert and user validation            | Longitudinal or multi-institution outcomes              |
| Reproducibility         | Docker, scripts, JSON/CSV evidence                         | Clean-clone one-command package and independent rerun             | DOI archive and artifact review                         |
| Literature/manuscript   | Evidence and contribution direction exist                  | Systematic related-work matrix and frozen journal manuscript      | Stronger theory/generalization and broader significance |
| Ethics/privacy          | Synthetic/anonymized development evidence                  | Approval, consent, minimization, retention, dual-use statement    | Independent oversight and longitudinal harm monitoring  |

## Remaining Q2 Work — Batch 6–10

6. **Human auditor usefulness study.** Obtain applicable ethics/institutional
   approval before recruitment; compare with-AI and without-AI triage time,
   prioritization accuracy, confidence/calibration, and unsafe acceptance.
7. **Full thesis and role-based black-box validation.** Execute signed,
   dated admin/teacher/student/auditor scenarios, expert validation, user
   response, feasibility analysis, and reliability analysis.
8. **Clean-room reproducibility package.** Complete as
   `docs/evidence/REPRODUCE.md`: one entry command per final table, pinned
   environment/model metadata, seeds where the pipeline is deterministic
   (explicitly flagged where LLM sampling makes exact reproduction
   impossible), a SHA-256 checksum per canonical artifact, expected output,
   and a data statement. One table (ASVS traceability) was verified with a
   live rerun; a true separate-clone rerun and the remaining
   Docker/LLM-dependent tables are documented but not yet executed — still
   open.
9. **Related work and frozen manuscript.** Use a documented search protocol;
   compare secure LMS, web/hybrid IDS, LLM-SOC, explainable IDS,
   prompt-injection, and alert-management work; produce final figures and
   supplements.
10. **Current journal verification.** At submission time verify Scopus
    coverage, category quartile, scope, article type, fees, ethics/data/code
    policy, and author checklist for one primary and two fallback journals.

## Product/Deployment Work That Also Remains

- Close high-risk browser-token and ASVS gaps.
- Test the production VPS, TLS/CSP/CORS, backup restore, retention, monitoring,
  and incident response.
- Add frontend unit/integration coverage and clear lint warnings.
- Complete real school deployment only after privacy, consent, operational,
  and account-provisioning controls are approved.
