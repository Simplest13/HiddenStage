# HiddenStage — Post-Launch Technical Debt

**Date:** 27 November 2026
**Rule applied:** only launch-safety or reliability defects were fixed in this pass. Everything below is classified and deferred, not silently forgotten.

## Priority A — fix in the first post-launch iteration

| Item | Ref | Impact | Why deferred | Proposed work |
|---|---|---|---|---|
| No Content-Security-Policy | BUG-18 | XSS impact is not constrained by policy | A policy must be derived from observed violations; no staging to observe | Add `Content-Security-Policy-Report-Only` middleware, collect violations across login, uploads, media/Cloudinary and API origins, then enforce with `frame-ancestors 'none'` |
| No account export/deletion | BUG-19 | Privacy/legal exposure; no user self-service | Retention rules for invoices, commitments, audits, attachments and verification documents need legal approval | Define retention matrix → export endpoint (JSON/ZIP) → re-authenticated deletion with session revocation, documented cascades/anonymisation and audit entries |
| No error monitoring or health probe | BUG-22 | Outages are invisible until users report them | Needs a monitoring account, DSN and alert destination | Backend + frontend Sentry (or equivalent) with PII scrubbing, external uptime probe on the health endpoint, 5xx/auth-failure alerts |
| No E2E job in CI | BUG-20 | Browser regressions can merge | Needs a composed stack job and seeding strategy | Playwright job with backend + seeded DB + built frontend, traces/screenshots on failure, required check |
| Stale auth E2E specs | BUG-16 | Auth coverage is misleading | Rewriting without running the suite risks hiding regressions | Split `register()` into submit-only and wait-for-session helpers; assert the onboarding wizard's first step; run `e2e/auth.spec.ts` |
| SSE is single-process only | BUG-10 | Realtime breaks under horizontal scaling | Needs topology decision | Move the event bus to Redis pub/sub (or equivalent) so messages fan out across workers; document worker/timeout configuration |

## Priority B — quality and hardening

| Item | Ref | Impact | Proposed work |
|---|---|---|---|
| Main JS chunk over 500 kB | HS-014 / BUG-25 | Slower first paint on cold caches | Measure on the production host first; then route-level splitting and dependency review. Do not chase Lighthouse scores |
| Duplicate historical migration files | HS-015 | Future merge-conflict risk (the condition that produced HS-002) | Only with a production schema comparison and a tested squash/merge plan; never delete history blindly |
| Video/document uploads validate extension + size only | HS-016 residual | Spoofed `.mp4`/`.pdf` accepted | Add container signature checks (ISO-BMFF `ftyp`, `%PDF-`) once playback/preview behaviour is confirmed |
| No CSP/HSTS staging proof | BUG-03/18 | Config can regress unnoticed | Add header assertions to the staging smoke script |
| Missing `NUM_PROXIES` / shared cache | BUG-11 | Throttles per worker and possibly per proxy IP | Configure Redis and the real proxy hop count; verify two-IP buckets and credential-stuffing protection |
| Triage inbox has no pagination | triage feature | 100-case hard caps hide backlog | Add cursor pagination and filters when case volume grows |
| Triage note metadata stored as JSON text | triage feature | Case-insensitive search is awkward | Normalise notes into a queryable column if reporting is needed |
| Corporate prospect CRM persistence is missing | Batch 10 | Unregistered leads must not reuse customer profiles or fake accounts | Founder approval for additive lead, stage-history and follow-up schema |
| Purchase-order architecture is undocumented as a live workflow | Commercial documents | The current schema has no PO model or lifecycle | Implement only after founder approval of the proposed customer-issued PO design and document-access policy |
| GST/tax snapshot representation is missing | Commercial tax | Quotation and commitment totals cannot represent tax-inclusive, tax-exclusive or unspecified tax treatment authoritatively | Add an approved immutable tax snapshot schema after accounting/legal review |

## Priority C — coverage and process

| Item | Impact | Proposed work |
|---|---|---|
| No PostgreSQL concurrency test (10 parallel accepts) | Locking correctness is unproven | Add a `TransactionTestCase` with threads against the CI `postgres:16` service |
| No load/index baseline (BUG-23) | Index decisions are guesswork | Seed ~10k events / ~2k professionals in staging, record query counts and `EXPLAIN`, add only justified indexes |
| Frontend unit suite takes ~5 minutes | Slows every CI run and local loop | Enable `isolate: false` (Vitest reports ~124s saving) or split slow dashboard files; verify isolation safety first |
| No axe/keyboard audit (BUG-24) | WCAG 2.2 AA status unknown | Automated axe pass plus manual keyboard/modal/contrast checks; fix high-impact issues |
| No sitemap/robots/OG metadata (BUG-24) | Poor discovery; private pages may be indexed | Generate sitemap and canonical/OG tags; noindex workspace routes at the host or per-route |
| Marketing/legal copy still describes a preview | Public trust and legal exposure (BUG-17) | Owner-approved copy and a real contact destination |
| No documented migration rollback runbook | Recovery during a bad deploy is improvised | Document forward-fix and rollback steps per migration, plus backup/restore rehearsal |

## Accepted debt (explicit)

### Batch 07 conditional-freeze debt

Batch 11: **B07-04** authorized dashboard counts, **B07-05** dashboard loading/empty/failure states, **B07-13** opportunity loading/empty/retry/error states, **B07-20** duplicate-click protection, **B07-21** failed invitation feedback, **B07-22** mutation refresh, and **B07-34** remaining non-security UI transition coverage.

Batch 12: **B07-11** draft/withdrawn visibility matrix and **B07-37** preparation privacy and persistence-boundary verification remain deferred. Cross-module procurement integration is now locally verified; PostgreSQL, Redis/distributed-session and browser evidence remain infrastructure debt.

Deferred domain enhancement: **B07-31** explicit participation revocation, which is not represented by the current domain model.

The B07-29 quotation authorization correction is implemented and locally verified. The future Batch 08 quotation handover portion of **B07-40** remains an entry acceptance requirement; it is not implemented in Batch 07.

- **BUG-08 custom service** is not implemented: awaiting the product decision between a customer-side custom-category control and a seeded `other` category.
- **BUG-13** relies on existing atomic/`select_for_update` code and unique constraints; the missing piece is proof under PostgreSQL concurrency, not a known defect.
- **BUG-27** contact privacy is implemented with the privacy-conservative policy; the owner still needs to confirm the commercial rule in writing.
- **BUG-01 rotation** is not technical debt — it is an open P0 security action owned by the account owner.

No production data, migration, credential or deployment was modified while producing this backlog.

## Batch 10 checkpoint handover

- Administration cache isolation after logout/account switching and delayed responses is covered by controlled-promise frontend regressions; cross-process Redis behavior remains unverified.
- Dedicated administration frontend component coverage is complete; responsive/browser validation remains open.
- Server-side pagination for the registered-customer array contract remains deferred pending a compatible API decision.
- Granular staff/reviewer permissions remain a founder-approved policy decision; communication-report viewer/reviewer permissions are already separate and executable.

## Batch 11 hardening handover

- Expired cached sessions are now checked against authoritative database expiry before cached data is accepted; the regression is local SQLite evidence only.
- Administration customer-list N+1 behavior was corrected and measured at 2 queries for 40 synthetic customers; PostgreSQL production performance remains unverified.
- P0 administrator credential rotation, session revocation and tracked sensitive-artifact remediation remain owner-controlled blockers.
- PostgreSQL, Redis/SSE, live browser, Android and iOS verification remain blocked by unavailable isolated tooling/services.

## Batch 12 integration handover

- Persisted controlled-matching and independent-discovery procurement journeys pass on isolated SQLite, including quotation revisions, package/itemized lines and commitments.
- Password-change session behavior is now covered: the initiating session remains valid, other sessions fail the Django auth-hash check, and unsuccessful changes do not mutate credentials.
- Populated commercial query baselines are evidence for follow-up PostgreSQL/load testing, not production performance approval.
- Deployment check warning inventory is 8 `drf_spectacular.W001`, 44 `drf_spectacular.W002` and five synthetic local security warnings; schema cleanup and production HTTPS settings remain open.
