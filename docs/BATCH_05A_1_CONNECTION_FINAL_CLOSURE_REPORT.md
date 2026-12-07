# Batch 05A.1 — Secure Connection Final Closure Report

**Date:** 2026-12-06  
**Scope:** Security, migration, release isolation, documentation, and validation closure for Batch 05A.  
**Commercial stage:** Manual Bengaluru pilot remains the current commercial stage.

## Verdict

# BATCH 05A.1 CONDITIONALLY COMPLETE — EXPLICIT VALIDATION BLOCKERS REMAIN.

### Development readiness

The additive lifecycle is implemented locally and regression-tested. Batch 05B development may begin only as a separately scoped, reviewable design/development effort; this batch did not implement messaging.

### Public release readiness

Not ready. The secure flag remains disabled. Controlled browser Journeys A–F and PostgreSQL concurrency validation remain outstanding.

## Requirement-by-requirement matrix

| Requirement | Implementation/evidence | Result/gap |
|---|---|---|
| Separate secure flag | `apps/core/release.py`, router guards, API gates | PASS; default false |
| Pending customer request | `connection_services.request_connection` | PASS |
| Explicit manager decision | `manager_decide`, current-attempt UUID required | PASS |
| Expiry | `expire_connection`, `EXPIRED` transition, 14-day deadline | PASS |
| Withdrawal/disconnect | lifecycle services and secure action API | PASS |
| Directional block/unblock | restriction model/services | PASS; no automatic restore |
| No conversation side effect | request/accept services and tests | PASS |
| Legacy mutation isolation | legacy POST/DELETE return `410` | PASS |
| Historical compatibility | migrations 0007/0008 and executor test | PASS on SQLite |
| Privacy-safe serialization | `CustomerConnectionSerializer` | PASS for inspected fields |
| Transactional notification | notification and transition writes inside atomic service transaction | PASS; publication is post-commit |
| Customer/provider navigation | secure capability used in workspace config | PASS after hardening |
| PostgreSQL locking/concurrency | `select_for_update` present | BLOCKED: local role authentication failed |
| Real browser journeys | shared default-disabled profile only | BLOCKED: controlled enabled journeys not executed |

## Defects discovered and fixed

1. Workspace navigation used `customer_manager_connections`/`restricted_messaging`; it now uses `secure_customer_manager_connections`.
2. Missing release metadata kept capability navigation visible while loading; capability navigation now fails closed.
3. Legacy relationship deletion could bypass lifecycle; it now returns `410 Gone`.
4. Accept/decline/withdraw accepted omitted attempt identifiers; current-attempt UUID is now mandatory.
5. Historical migration validation was missing; a migration-executor regression test was added.

## State machine

`PENDING -> ACCEPTED | DECLINED | WITHDRAWN | EXPIRED | DISCONNECTED(block)`  
`ACCEPTED -> DISCONNECTED(disconnect/block)`  
`LEGACY_ACTIVE -> DISCONNECTED | PENDING(fresh customer consent)`  
`WITHDRAWN`, `DECLINED`, `EXPIRED`, and `DISCONNECTED` are terminal for that attempt. A fresh request increments `request_sequence` and receives a new `request_attempt_id`. Active directional restrictions prevent fresh requests.

## Authorization and privacy

Customer request creation derives the customer from authentication and validates corporate completion, verification, active status, and agency eligibility. Managers can decide only their own incoming requests. Participants alone can disconnect/block; only the blocker can remove that restriction. Third-party access is rejected by participant-scoped queries/service checks. Detailed contract and matrix: [`CONNECTION_API_CONTRACT.md`](./CONNECTION_API_CONTRACT.md), [`CONNECTION_SECURITY_TEST_MATRIX.md`](./CONNECTION_SECURITY_TEST_MATRIX.md).

Notes are bounded to 1000 characters and rendered as text. The implementation does not claim comprehensive contact-sharing/DLP prevention.

## Browser Journeys A–F

The shared browser was verified in the default release state: the synthetic agency profile showed `Share` and the privacy note, with no Connect, Message, Request Quote, email, or phone action. Journeys A–F require a controlled local secure-flag override and separate authenticated synthetic browser contexts. They were not executed in this closure, so no mock or inferred PASS is reported.

## Migration and PostgreSQL evidence

The migration executor test passed from network 0006 through 0008 with historical relationship/conversation/message preservation and no fabricated consent. Local PostgreSQL is installed/running and accepting connections, but authentication for the configured `hiddenstage` role failed. PostgreSQL concurrency is therefore explicitly unexecuted; see [`CONNECTION_MIGRATION_VALIDATION_REPORT.md`](./CONNECTION_MIGRATION_VALIDATION_REPORT.md).

## Final regression

After the final backend hardening changes:

- Full backend suite: **294 tests, OK, 3 skipped**; `check` and `makemigrations --check --dry-run` passed.
- Frontend: **13 files, 63 tests, OK** with `npx vitest run --pool=threads --maxWorkers=1 --reporter=dot`.
- Frontend typecheck and build passed.
- Frontend lint passed with existing warnings only.
- `git diff --check` passed.
- Capacitor inspection (`npx cap ls`) was attempted but blocked before platform discovery because the installed CLI cannot load `capacitor.config.ts` with the repository’s TypeScript/Node combination. No Capacitor toolchain changes were made.

## Required next validation

1. Run the final full backend/frontend regression commands after the last edits.
2. Execute controlled browser Journeys A–F with secure connections enabled only locally.
3. Obtain authorized credentials for a newly created local PostgreSQL test database and run deterministic concurrency tests.
4. Keep the secure flag, messaging, legacy mutations, and unrelated capabilities disabled pending review.

## Batch 05A.2 reconciliation

The follow-up targeted validation is recorded in [`BATCH_05A_2_TARGETED_VALIDATION_REPORT.md`](./BATCH_05A_2_TARGETED_VALIDATION_REPORT.md). It supersedes the earlier browser/Capacitor execution status: local SQLite browser Journeys A–D now have evidence, Journey E/F remain independent-context limitations, and `npx cap ls` succeeds with the repository Node/TypeScript workaround. The public secure flag remains disabled by default and PostgreSQL authentication remains unresolved.
