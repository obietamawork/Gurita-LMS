# Supply-Chain Remediation Ledger — 2026-07-29

## Scope and method

This ledger records the post-modernization dependency audits, CycloneDX
inventories, and Trivy 0.72.0 container-image scans. Results are a
time-bounded observation against the scanner database available on
2026-07-29, not a claim that a component can never contain a vulnerability.

## Language dependency audits

| Ecosystem | Result | Disposition |
| --- | ---: | --- |
| Composer / PHP | 0 advisories | Laravel 13.23.0 on PHP 8.5.8; retain `composer audit` in release checks |
| Python / pip | 0 known advisories | Direct AI-service requirements are pinned and unused packages were removed |
| npm | 2 package entries representing one React Router RSC-mode CSRF advisory | The installed React Router 7.18.2 is the latest stable release. Gurita is a client-only Vite SPA and does not implement React Server Components or server actions, so the vulnerable execution path is not present. Track upstream; do not downgrade because older releases reintroduce multiple fixed advisories |

The npm disposition is conditional, not a vulnerability waiver. Reassess it
before adding server-side React, React Server Components, or server actions.

## SBOM inventory

| Artifact | CycloneDX | Components | Dependency records |
| --- | ---: | ---: | ---: |
| `frontend-cyclonedx.json` | 1.6 | 220 | 222 |
| `backend-cyclonedx.json` | 1.7 | 136 | 137 |
| `ai-service-cyclonedx.json` | 1.7 | 9 | 10 |

## Final image scan results

| Image | Critical | High | Medium | Low | Unknown | Total | Disposition |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| backend | 0 | 0 | 0 | 0 | 0 | 0 | No finding in the scan database |
| queue-worker | 0 | 0 | 0 | 0 | 0 | 0 | Same hardened PHP build as backend |
| frontend | 0 | 0 | 0 | 0 | 0 | 0 | No finding in the scan database |
| ai-service | 0 | 0 | 0 | 0 | 0 | 0 | No finding in the scan database |
| nginx | 0 | 0 | 0 | 0 | 0 | 0 | No finding in the scan database |
| redis | 0 | 0 | 0 | 0 | 0 | 0 | No finding in the scan database |
| PostgreSQL | 1 | 14 | 21 | 2 | 1 | 39 | Track upstream official-image rebuild; see below |
| Traefik | 0 | 18 | 12 | 0 | 3 | 33 | Track upstream release; see below |
| Mailpit | 0 | 0 | 0 | 0 | 1 | 1 | Development-only; exclude from production |

### Upstream residuals

- The PostgreSQL findings are in the embedded `gosu` Go binary
  (`stdlib` and `golang.org/x/sys`), not the PostgreSQL server packages.
  PostgreSQL is pinned to the current 18.4 Alpine line, its OS packages are
  upgraded during the image build, it is exposed only on loopback, and the
  pre-upgrade PostgreSQL 16 logical backup was verified before migration.
  Owner: platform maintainer. Action: rebuild after the official image ships a
  corrected `gosu`; due date: next monthly scan or seven days after upstream
  availability, whichever is earlier.
- Traefik is pinned to 3.7.1, the dashboard is disabled, published ports bind
  only to loopback in the development composition, and the Docker socket is
  read-only. Findings are in the upstream Go application and dependencies.
  Owner: platform maintainer. Action: upgrade and rescan when a corrected
  stable image is published; do not expose this development proxy as the
  production edge.
- Mailpit 1.30.6 is a development mail sink and must not be included in a
  production deployment profile. Its remaining scanner entry has unknown
  severity and no published fix. Owner: platform maintainer. Action: exclude
  from production and continue the monthly upstream rescan.

## Release decision

The application images and runtime dependency sets are acceptable for
continued development and controlled research. Public production deployment
remains conditional on secret rotation, a production-only Compose/profile
review, TLS and header verification, and closure or explicit risk acceptance
of the infrastructure findings above. The machine-readable scan reports in
this directory are the authoritative evidence for the counts.
