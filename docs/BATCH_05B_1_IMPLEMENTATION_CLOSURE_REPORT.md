# Batch 05B.1 — Secure Messaging Implementation Closure Report

**Date:** 2026-12-07  
**Scope:** targeted implementation closure and security validation  
**Release posture:** public messaging disabled by default

## 1. Executive verdict

**C — FUNCTIONALLY INCOMPLETE.** Approved security foundations and the main
message policy are implemented, but the complete frontend workflow, administrative
review validation, populated historical migration validation, Redis cross-process
execution, PostgreSQL concurrency execution, independent-account browser journeys,
and workspace viewport verification are not all complete. These are not being
reclassified as infrastructure blockers when implementation remains partial.

## 2. Corrections completed

- Added durable pair-only block/unblock for event-only communication.
- Hardened manager-side conversation resolution with explicit customer targeting.
- Required current request-attempt provenance for pending sends.
- Preserved accepted/event invitation provenance and revalidated active invitations.
- Added contact-sharing rejection for new messages and counterpart-facing historical
  redaction using `[Contact information hidden]`.
- Replaced new unread calculations with participant-specific read cursors.
- Added durable message-source notification deduplication.
- Added immutable report-audit application behavior and permissioned admin review.
- Added Redis recipient-channel SSE adapter, atomic technical limits, stream leases,
  post-commit publication, and explicit local-only fallback behavior.
- Removed the frontend attachment composer, added capability-aware read-only state,
  2,000-character count, stable retry idempotency, and read-cursor updates.
- Blocked development static access to `chat_attachments` paths.

## 3. Schema and migrations

Current additive schema is defined by `CommunicationPair`, canonical conversation
scope/uniqueness, message authorization/provenance/idempotency/ordinal fields,
`ConversationReadState`, `CommunicationReport`, `CommunicationReportAudit`, and
`Notification.source_message` with a conditional unique constraint.

Migrations: `network.0009`, `network.0010`, and `accounts.0006`. Fresh isolated
SQLite migration and drift checks pass. A populated historical MigrationExecutor
run covering every required commercial record type was not completed in this pass.

## 4. Authorization, quota, privacy, and reporting

Central policy code is in `apps/network/messaging_policy.py`. Pair locks and
connection state preserve pending/accepted/disconnected/legacy semantics. Event
authorization is invitation-based and does not require general acceptance.

Focused tests cover intro-once behavior, three follow-ups, fourth-send rejection,
stale attempts, idempotent retries, conflicting payloads, notification dedupe,
contact rejection/redaction, and participant read state. New message writes reject
attachments, blank content, over-length content, and contact-sharing patterns.

Reports validate participant/counterpart/message ownership and bounded categories
and descriptions. Admin review is permission-gated; audit rows are append-only in
application code and deletion is disabled through supported admin paths. No
automatic account sanctions or permanent retention policy was introduced.

## 5. Redis, SSE, and limits

`apps/network/events.py` now publishes minimal recipient-scoped signals through
Redis when `HIDDENSTAGE_REDIS_URL` is explicitly configured. Database commit comes
first. Redis publication failure cannot invalidate a committed message. The
frontend reconciles persisted state after reconnect and tolerates duplicate
signals.

`technical_limits.py` implements 30 messages/minute/account, 10 resolutions/
minute/account, 5 reports/hour/account, and three concurrent SSE streams/account.
Production fails closed when Redis coordination is unavailable; local runtime may
use the explicit in-process fallback. No authorized local Redis was available, so
cross-process execution and outage integration remain unverified.

## 6. Frontend and workspace

The customer network messaging surface now consumes backend capabilities, shows
pending allowance/read-only state, uses text-only composition, displays the
2,000-character count, retains retry keys for logical submissions, refreshes read
cursors, and reconciles realtime state through the persisted conversation API.

The complete manager/event entry-point workflow, reporting controls, independent
browser journeys, responsive/accessibility matrix, and known sidebar bottom-action
defect were not fully browser-validated. They remain closure work, not accepted
as complete by this report.

## 7. Validation evidence

- `python manage.py check`: **PASS**
- `python manage.py makemigrations --check --dry-run`: **PASS — No changes detected**
- Default release isolation: **9 tests passed** for foundation/release restrictions
- New focused messaging suite: **5 tests passed**
- Frontend `npm run typecheck`: **PASS**
- Full closure regression: **301 discovered, 298 passed, 0 failed, 3 skipped**.
  The earlier Batch 05B baseline was 296 discovered, 293 passed, 0 failed, and 3
  skipped; it is retained as historical evidence only.
- No PostgreSQL concurrency execution: local role authentication blocker carried
  forward from Batch 05A.2.
- No Redis cross-process execution: no authorized local Redis configured.
- No independent-account browser execution: shared-cookie limitation remains.

## 8. Required owner actions

1. Provide the normal owner-managed authorized local PostgreSQL role/database and
   rerun the executable concurrency suite without weakening authentication.
2. Provide an authorized local Redis instance and run two-process SSE, distributed
   limit, lease cleanup, and outage tests.
3. Provide independent Playwright contexts/profiles for cross-account browser
   journeys and responsive/accessibility checks.
4. Complete manager/event/reporting UI validation and fix the sidebar bottom-action
   viewport defect before any release discussion.

## 9. Batch 05C prerequisites

Batch 05C must not start until this report's incomplete requirements are closed,
the PostgreSQL/Redis/browser blockers are either validated or formally owned, and
public messaging remains disabled pending separate release approval.
