# Dependency Audit Snapshot - 2026-07-29

## Purpose

This artifact records a read-only dependency audit for the secure-by-design and OWASP A03:2025 evidence package. It is an open-risk snapshot, not a closure claim.

## Commands

```powershell
docker compose exec -T backend composer audit --locked --format=json
docker run --rm -v "${PWD}/frontend:/app" -w /app node:22 npm audit --omit=dev --json
```

## Results

| Ecosystem | Scope | Result | Severity summary |
| --- | --- | --- | --- |
| Composer | Locked backend dependencies | 29 advisories affecting 13 packages | 4 high, 19 medium, 4 low, 2 without a reported severity in the parsed result |
| npm | Production frontend dependencies | 2 findings affecting `react-router` and direct dependency `react-router-dom` | 2 moderate |

Composer packages reported with one or more advisories:

- `aws/aws-sdk-php`
- `guzzlehttp/guzzle`
- `guzzlehttp/psr7`
- `laravel/framework`
- `league/commonmark`
- `mtdowling/jmespath.php`
- `symfony/http-foundation`
- `symfony/http-kernel`
- `symfony/mailer`
- `symfony/mime`
- `symfony/polyfill-intl-idn`
- `symfony/routing`
- `symfony/yaml`

The npm audit reported a fix through `react-router-dom@7.18.1`. Because that is a major-version migration relative to the current application contract, it must be evaluated with build, route, authentication, authorization, and navigation regression tests rather than applied blindly.

## Interpretation

- The current lockfiles do not support a supply-chain-secure or OWASP A03:2025 closure claim.
- Advisory count is not equivalent to exploitability in this deployment. Each advisory still requires reachability and configuration analysis.
- A remediation run must preserve reproducibility: capture pre/post lockfile hashes, advisory identifiers, version changes, test results, and any accepted-risk rationale.
- This snapshot does not include an SBOM, container-image vulnerability scan, provenance/signing evidence, or continuous audit job.

## Required Closure Evidence

1. Triage all high-severity Composer advisories first and record exploitability.
2. Upgrade within supported framework constraints and rerun backend security tests plus the full smoke test.
3. Plan and regression-test the React Router major upgrade.
4. Generate CycloneDX or SPDX SBOMs for backend, frontend, AI service, and built images.
5. Scan the final images and record remediation or accepted-risk decisions.
6. Repeat both audits and retain machine-readable output after remediation.
