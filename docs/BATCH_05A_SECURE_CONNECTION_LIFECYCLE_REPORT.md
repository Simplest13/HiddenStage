# Batch 05A — Secure Customer–Manager Connection Lifecycle Report

**Date:** 2026-12-06  
**Scope:** Batch 05A only  
**Mode:** Conditional schema approval continuation; additive local implementation completed. Public release remains disabled.

## A. Executive summary

Batch 05A now implements the approved additive lifecycle on the existing `CustomerConnection` relationship. The implementation preserves one durable row per pair, distinguishes request attempts, records explicit state transitions, supports directional restrictions, expires pending requests after 14 days, persists notifications transactionally, and never creates conversations as a connection side effect. Secure connections and messaging remain disabled by default.

The corrected schema proposal is delivered separately in [`CUSTOMER_CONNECTION_SCHEMA_PROPOSAL.md`](./CUSTOMER_CONNECTION_SCHEMA_PROPOSAL.md). No remote or production migration, public feature activation, messaging implementation, or new realtime infrastructure was performed.

## B. Database safety evidence

- Database-dependent commands were restricted to a fresh isolated local SQLite file.
- No remote Neon or production database was accessed.
- No real customer records were read or modified.
- The existing local safety procedure remains the required path: clear `DJANGO_ENV_FILE`, set `HIDDENSTAGE_LOCAL_RUNTIME=1`, select the isolated SQLite file, and verify engine/target before any future database operation.
- The previously established wrapper is [`start-local.ps1`](../hiddenstage-backend/scripts/start-local.ps1); it explicitly selects loopback SQLite and refuses remote targets when local-runtime mode is enabled.
- Only additive migrations `0007` and `0008` were generated and applied to the isolated local SQLite file.

## C. Existing architecture audit

### Capability matrix

| Capability | Existing implementation | Batch 05A requirement | Result |
|---|---|---|---|
| Customer–manager identity | `CustomerConnection(customer, provider)` user pair | Eligible customer + eligible manager/agency identity | Partial; target eligibility is not enforced by legacy connect path |
| Request state | Legacy rows are immediate-active; new secure rows are lifecycle-controlled | Pending/accepted/declined/withdrawn/expired/disconnected | Implemented additively |
| Consent evidence | New rows record initiator, attempt, decision actor/time, and transitions; legacy evidence remains unknown | Explicit manager decision and actor | Implemented for new rows; legacy preserved as unknown |
| Duplicate protection | Unique pair only; `get_or_create` | Pending/accepted conflict handling and transactional transitions | Partial |
| Directional block | `CustomerConnectionRestriction` | Separate blocker-owned restriction | Implemented |
| Transition history | `CustomerConnectionTransition` with application-level immutable save guard | Immutable lifecycle audit | Implemented; DB-trigger immutability not claimed |
| Customer list | Participant-scoped list | State-aware customer management | Partial |
| Manager inbox | Secure request list/action API and safe frontend view | Incoming request management | Implemented behind disabled flag |
| Conversation creation | Secure request path never creates conversations; legacy path remains independently disabled | No conversation before separate messaging policy | Corrected |
| Existing messages | Participant-scoped conversation reads | Preserve authorized history without new messaging | Existing read compatibility |
| Notifications | Immediate `Notification` creation in connect/association flows | Post-commit minimal lifecycle notifications | Existing mechanism reusable; lifecycle events missing |
| Admin audit | Append-only `AdminAuditLog` for admin actions | Relationship transitions and investigation history | Existing model insufficient alone |
| Release control | `customer_manager_connections=false`, `restricted_messaging=false` | Separate secure-connection flag from messaging | Existing policy is correctly fail-closed |
| Frontend customer route | Guarded by `customer_manager_connections` | State-aware connection page | Route correctly unavailable while flag is false |
| Frontend agency profile | No connection action after Batch 04.1 | Conditional Connect action only when enabled | Correctly absent |

### Identity and authorization findings

- `CustomerConnection` is user-scoped, not business-scoped.
- Customer identity is represented by the authenticated `User` plus `CustomerProfile` and its authorized primary `BusinessRepresentative` on a `CUSTOMER_ORGANIZATION` business.
- Manager identity is represented by the authenticated `User` plus `ProviderProfile(kind=MANAGER)`, business identity, verification, completion, active services, and explicit coverage.
- `BusinessRepresentative` supports a single active primary representative per business, but the relationship table does not record which business representative authorized a request. The proposal therefore preserves the current account-level relationship while documenting the multi-representative limitation.
- Existing manager–worker `NetworkInvitation` / `NetworkAssociation` records are a different domain and must not be reused for customer–manager consent.

### Legacy behavior findings

- `POST /api/v1/network/connections/connect/` is backend-gated to HTTP `410 Gone` by `feature_enabled("customer_manager_connections")` in the current release.
- If enabled, the legacy path resolves a provider/user or username, does not enforce the public agency eligibility matrix, uses `get_or_create`, updates notes, creates a `Conversation`, creates a notification, and publishes in-memory events.
- The legacy `DELETE /network/connections/<provider_id>/` mutation is now HTTP `410 Gone`; secure disconnect/block actions preserve the relationship and audit history.
- Existing conversation reads remain participant-scoped. New conversations and messages remain HTTP `410 Gone` because `restricted_messaging=false`.
- Existing connection serialization intentionally omits customer contact fields, but it still represents an active-style connection without lifecycle state and contains legacy fields such as message counts and notes that must be re-audited when the schema is approved.

## D. Relationship identity and state machine

The proposal reuses `CustomerConnection` as the stable relationship ID. Phase 1 initiator is customer-only. A manager request flow is not enabled by default.

The requested state machine is:

- `PENDING` — customer request awaiting eligible manager decision.
- `ACCEPTED` — explicit manager acceptance.
- `DECLINED` — explicit manager decline; no automatic reactivation.
- `WITHDRAWN` — customer withdrew while pending; no automatic reactivation.
- `EXPIRED` — pending request exceeded its 14-day deadline.
- `DISCONNECTED` — participant explicitly ended an accepted or compatibility relationship.
- `LEGACY_ACTIVE` — compatibility-only state for old immediate-active rows with no consent evidence.

Blocking is a directional restriction, not a shared status. An active restriction makes the relationship unavailable to the counterpart; unblocking never restores acceptance automatically.

## E. Schema proposal and implementation status

The full field, constraint, index, ER diagram, state diagram, migration strategy, rollback strategy, PostgreSQL locking, API compatibility, privacy, and historical policy are in [`CUSTOMER_CONNECTION_SCHEMA_PROPOSAL.md`](./CUSTOMER_CONNECTION_SCHEMA_PROPOSAL.md).

The approved implementation requires and now contains:

1. Lifecycle fields on `CustomerConnection`.
2. Directional `CustomerConnectionRestriction` support.
3. Immutable `CustomerConnectionTransition` history.
4. A compatibility-only `LEGACY_ACTIVE` state for historical rows without consent evidence.
5. `EXPIRED` state, 14-day backend enforcement, request-attempt UUID/sequence, and stale-attempt checks.
6. Nullable historical initiator evidence; no fabricated acceptance actor or timestamp.
7. No automatic conversion of historical rows to `ACCEPTED`.

**Approval status: conditionally approved and implemented locally. Migration and public activation remain local/release-gated.**

## F. Historical relationship compatibility

Historical records do not contain explicit manager-consent evidence. They must be retained and marked as legacy immediate-active during an approved migration, never silently treated as accepted. Existing conversations, messages, events, quotations, commitments, invoices, documents, and audit evidence must remain intact.

Legacy conversation reads should remain limited to existing authorized participants until a product-approved policy determines whether re-consent is needed. No new conversation or message capability is proposed in Batch 05A.

## G. API contracts

The secure lifecycle API is implemented behind a backend-authoritative flag:

- Reuse `/network/connections/` namespace.
- Keep legacy immediate-active `POST /network/connections/connect/` disabled.
- Add secure lifecycle endpoints only after schema approval and behind a separate backend-authoritative secure-connection flag.
- Derive acting customer/manager identity from authentication; never trust submitted customer, manager, business, or actor IDs.
- Use `401` for unauthenticated access, `403` for authenticated but unauthorized actions, `404` for inaccessible objects where existence should not leak, `409` for state/duplicate conflicts, `410` for disabled capability, and `400` for validation errors consistent with current conventions.
- Do not create conversations or expose messaging actions as a side effect of accepting a connection.

## H. Authorization matrix

| Operation | Customer | Target manager | Other customer | Other manager | Staff |
|---|---:|---:|---:|---:|---:|
| Create Phase 1 request | Own eligible identity only | No | No | No | Not by default |
| View incoming request | No | Own agency/represented manager only | No | No | Approved support path only |
| Accept/decline | No | Own pending request only | No | No | Explicit policy only |
| Withdraw | Own pending request only | No | No | No | No |
| Disconnect accepted | Own relationship | Own relationship | No | No | Explicit policy only |
| Block counterpart | Own directional restriction | Own directional restriction | No | No | Approved moderation path only |
| Remove own block | Own block only | Own block only | No | No | Approved moderation path only |
| Read relationship | Own relationships; privacy-safe fields | Own relationships; privacy-safe fields | No | No | Policy-controlled |
| Message/create conversation | Disabled in Batch 05A | Disabled in Batch 05A | Disabled | Disabled | Not enabled by this batch |

## I. Customer interface

Customer and manager lifecycle views were added behind the secure flag. Public agency profiles show Connect only when the flag and authenticated customer eligibility permit it; the default disabled release remains unchanged. No message or quote action is introduced.

## J. Manager interface

The secure network page supports incoming request accept/decline actions and only privacy-safe relationship summaries. It does not show email, phone, address, documents, unrelated events, financial data, or internal IDs.

## K. Release policy

Current backend release policy is fail-closed:

- `agency_discovery=true`.
- `customer_manager_connections=false`.
- `restricted_messaging=false`.
- `automated_payments=false`.
- Individual, worker, and talent public marketplaces disabled.

Batch 05A adds a separate `secure_customer_manager_connections=false` flag. Enabling secure connections must not enable any messaging flag. The legacy immediate-active endpoints remain disabled or return `410 Gone`.

## L. Notification behavior

The existing `accounts.Notification` model and notification list/mark-read endpoints are reused. Request and decision notifications are created in the lifecycle transaction with transition-based deduplication; in-memory events publish only after commit and are not treated as cross-process delivery.

## M. Privacy and audit controls

- Existing customer connection output omits customer email, phone, PIN, locality, city, state, and bio in `customer_details`.
- Existing conversation/message serializers expose participant-approved message content only to conversation participants, but message writes remain disabled.
- Public profile privacy remains controlled by Batch 04.1; the shared browser profile showed only `Share` and no connection/contact/messaging actions.
- The current `AdminAuditLog` is append-only and staff-facing, but its fixed action set and generic target fields do not capture a complete relationship lifecycle. The proposal recommends a dedicated immutable transition table.
- No arbitrary-text DLP claim is made for future introductory context; bounded validation and safe rendering are required after approval.

## N. Concurrency handling

Lifecycle transitions use `transaction.atomic()` and `select_for_update()` on the relationship row, preserve pair uniqueness, and return an existing pending attempt idempotently. Acceptance, decline, withdrawal, expiry, disconnect, and blocking re-check state under lock; accept/decline/withdraw require the current request-attempt UUID.

SQLite cannot prove PostgreSQL row-lock semantics. PostgreSQL-specific validation remains pending if no authorized local PostgreSQL instance is available.

## O. Browser evidence

The shared browser page was inspected at `/providers/batch041-agency`; it showed the synthetic agency, verified status, approved service/coverage, only `Share`, and the privacy note that contact and quotation workflows remain controlled. With the default release policy, no Connect, Message, Request Quote, email, or phone action was present.

The required Journeys A–F were not executed in this continuation. They require a controlled local feature override, synthetic local accounts, and actual browser/API evidence before release. This is an explicit release blocker.

## P. Regression test reconciliation

The current repository state, including prior Batch 04.1 work, last reported:

- Backend final: 294 discovered, 291 passed, 3 skipped.
- Frontend final: 13 test files, 63 passed.
- Added focused lifecycle, legacy-isolation, navigation, and migration tests covering pending creation, no conversation side effect, duplicate idempotency, stale/missing attempts, expiry, directional blocking, unblocking, cross-account authorization, and historical backfill.
- No meaningful tests were removed for Batch 05A.
- The expanded connection coverage is included in the current 294-test backend suite.

## Q. Final verification results

Read-only/static audit results:

| Check | Result |
|---|---|
| Required reference documents inspected | PASS |
| Existing network models/views/serializers/routes inspected | PASS |
| Existing notification and admin audit infrastructure inspected | PASS |
| Existing frontend network API/page/routes inspected | PASS |
| Release restrictions confirmed | PASS |
| Corrected schema proposal | PASS |
| Additive local migrations | PASS — `network.0007_secure_customer_manager_connections`, `network.0008_connection_consistency` |
| Isolated SQLite migration | PASS — fresh `hiddenstage-batch05a-runtime.sqlite3` |
| Model/migration changes | PASS locally; no production/remote migration |
| Backend full suite | PASS — 294 discovered, 291 passed, 3 skipped |
| Frontend full suite | PASS — 13 files, 63 tests |
| Frontend typecheck/build | PASS |
| Repository diff check | PASS |
| Capacitor platform inspection | BLOCKED — CLI TypeScript-config loader incompatibility |
| Remote/production database access | NOT RUN — prohibited |
| Batch 05A browser journeys | NOT RUN — controlled activation/review remains pending |

## R. Files changed

Batch 05A added only these deliverables:

- [`docs/CUSTOMER_CONNECTION_SCHEMA_PROPOSAL.md`](./CUSTOMER_CONNECTION_SCHEMA_PROPOSAL.md)
- [`docs/BATCH_05A_SECURE_CONNECTION_LIFECYCLE_REPORT.md`](./BATCH_05A_SECURE_CONNECTION_LIFECYCLE_REPORT.md)
- [`hiddenstage-backend/apps/network/models.py`](../hiddenstage-backend/apps/network/models.py)
- [`hiddenstage-backend/apps/network/connection_services.py`](../hiddenstage-backend/apps/network/connection_services.py)
- [`hiddenstage-backend/apps/network/views.py`](../hiddenstage-backend/apps/network/views.py)
- [`hiddenstage-backend/apps/network/serializers.py`](../hiddenstage-backend/apps/network/serializers.py)
- [`hiddenstage-backend/apps/network/urls.py`](../hiddenstage-backend/apps/network/urls.py)
- [`hiddenstage-backend/apps/network/migrations/0007_secure_customer_manager_connections.py`](../hiddenstage-backend/apps/network/migrations/0007_secure_customer_manager_connections.py)
- [`hiddenstage-backend/apps/network/migrations/0008_connection_consistency.py`](../hiddenstage-backend/apps/network/migrations/0008_connection_consistency.py)
- [`hiddenstage-backend/apps/network/test_customer_connection_lifecycle.py`](../hiddenstage-backend/apps/network/test_customer_connection_lifecycle.py)
- [`hiddenstage-backend/apps/core/release.py`](../hiddenstage-backend/apps/core/release.py)
- [`hiddenstage-frontend/src/app/router/router.tsx`](../hiddenstage-frontend/src/app/router/router.tsx)
- [`hiddenstage-frontend/src/features/discovery/DiscoveryPages.tsx`](../hiddenstage-frontend/src/features/discovery/DiscoveryPages.tsx)
- [`hiddenstage-frontend/src/features/customer/CustomerNetworkPage.tsx`](../hiddenstage-frontend/src/features/customer/CustomerNetworkPage.tsx)
- [`hiddenstage-frontend/src/shared/api/backend/network.ts`](../hiddenstage-frontend/src/shared/api/backend/network.ts)
- [`hiddenstage-frontend/src/shared/api/backend/types.ts`](../hiddenstage-frontend/src/shared/api/backend/types.ts)
- [`PRODUCT.md`](../PRODUCT.md)

All unrelated existing worktree changes were preserved.

## S. Remaining product decisions

Approval is required for:

1. Whether the compatibility-only `LEGACY_ACTIVE` state is acceptable.
2. Historical conversation access and whether/when re-consent is required.
3. Directional block removal and staff moderation policy.
4. Whether manager-initiated requests remain permanently disabled for Phase 1.
5. Introductory-context policy, including contact-sharing and abuse handling.
6. Duplicate request response semantics: idempotent existing pending response versus `409`.
7. Transition audit visibility and retention policy.
8. Multi-representative business authorization semantics.

No permanent expiry, reconnection cooldown, message quota, or retention duration was invented.

## T. Batch 05B prerequisites

Batch 05B must start only after the secure connection schema and policy are approved. It must separately specify accepted-relationship messaging, pre-acceptance communication, event-specific communication, durable notification delivery, cross-process realtime behavior, attachment/privacy controls, abuse reporting, and rate limiting. Existing in-memory SSE is not sufficient as a cross-process delivery guarantee.

## U. Final verdict

# BATCH 05A CONDITIONALLY COMPLETE — EXPLICIT BLOCKERS REMAIN.

**Development readiness:** the additive lifecycle is implemented and backend-tested against isolated SQLite.  
**Production/release readiness:** blocked until all real browser Journeys A–F are executed with synthetic accounts, authorized PostgreSQL concurrency validation is performed or explicitly accepted as a blocker, and the secure feature receives a deliberate release activation decision. Messaging remains disabled.

## Batch 05A.2 reconciliation

See [`BATCH_05A_2_TARGETED_VALIDATION_REPORT.md`](./BATCH_05A_2_TARGETED_VALIDATION_REPORT.md) for the updated targeted evidence. Journeys A–D were exercised locally against isolated SQLite; E/F require independent browser contexts. The secure connection page now uses the secure request endpoint and lazily expires stale pending requests. Capacitor inspection succeeds with `NODE_OPTIONS=--experimental-strip-types`; PostgreSQL row-lock validation remains unexecuted because local role authentication failed.
