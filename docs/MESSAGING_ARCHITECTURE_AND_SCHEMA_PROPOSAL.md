# Batch 05B Messaging Architecture and Schema Proposal

**Status:** Architecture checkpoint — **approval required before implementation**  
**Scope:** Secure customer–manager messaging, event-scoped communication, unread state, Redis/SSE delivery, and abuse reporting.  
**Release posture:** Messaging remains disabled publicly. No remote Neon, production infrastructure, or real customer data was accessed.

## 1. Executive conclusion

The existing schema is not sufficient for Batch 05B. It supports historical two-party conversations and messages, but it does not safely distinguish general versus event conversations, associate messages with a connection request attempt, enforce the three-message pending quota transactionally, make retries idempotent, store participant-specific read state, or provide durable message/user reports.

The proposal therefore requires additive schema changes. Per the Batch 05B approval gate, implementation, model edits, and migrations stop here pending explicit repository-owner approval.

The unresolved Batch 05A.2 blockers carry forward: local PostgreSQL role authentication/concurrency validation is unavailable, and independent-account browser validation was incomplete. SQLite can support development tests but cannot prove PostgreSQL locking behavior.

## 2. Audited existing architecture

### Identity and eligibility

- `accounts.User` is UUID-based, email-unique, role-limited to `CUSTOMER` and `PROVIDER`, and has `is_active` plus email verification state.
- `profiles.CustomerProfile` and `profiles.ProviderProfile` hold corporate/customer and manager/provider eligibility data. Existing connection services already require active, verified, completed profiles and public agency eligibility.
- `accounts.Notification` is durable, user-owned, has optional event linkage, a safe action URL, and a single global `is_read` flag.

### Customer-manager relationship

`network.CustomerConnection` has one row per customer/provider pair, a unique pair constraint, current lifecycle status, `request_attempt_id`, `request_sequence`, request/expiry timestamps, decision/disconnect actors, and legacy source. `CustomerConnectionRestriction` stores directional active blocks. `CustomerConnectionTransition` is immutable and records status transitions, attempt UUID, actor, and metadata.

This is a strong lifecycle foundation, but one connection row is reused across attempts. Messaging must therefore copy the authoritative current attempt context onto each pre-acceptance message and evaluate writes under a locked connection row. Historical messages must not inherit new permissions merely because the pair row is later accepted again.

### Existing conversations and messages

`Conversation` currently contains only:

- `customer`
- `provider`
- nullable `event`
- timestamps

It has pair indexes but no scope field, no request-attempt association, no invitation/authorization reference, no database uniqueness, and no constraint that the event belongs to the customer or provider authorization context.

`ChatMessage` currently contains:

- `conversation`
- `sender`
- `content`
- nullable `attachment`
- global `is_read` and `read_at`
- timestamps

It has no idempotency key, request-attempt context, sequence/order key, message-scope checks, sender-participant constraint, or per-participant read state. Attachments are currently accepted by the legacy endpoint, which conflicts with the Batch 05B text-only policy.

### Existing API and frontend

Existing routes are:

- `GET/POST /network/conversations/`
- `GET /network/conversations/<id>/`
- `POST /network/conversations/<id>/messages/`
- `GET /network/stream/`

The legacy POST conversation and POST message paths only check `restricted_messaging`; they do not use the secure connection lifecycle or event invitation authorization. The message endpoint accepts attachments, creates notifications directly, and publishes the in-memory event before there is a centralized post-commit communication policy.

The frontend has `CustomerNetworkPage`, `NetworkPages`, `ecosystem.ts`, `network.ts`, and `realtime.ts`. The frontend currently determines much of the visible experience from route/config state and legacy API shapes. Batch 05B must return backend-authoritative capabilities and must not treat cached relationship state as permission.

### Realtime and Redis

`apps/network/events.py` implements a process-local threaded queue singleton. `RealtimeStreamView` subscribes the authenticated user to that singleton and emits SSE heartbeats. This is not cross-process delivery and is not Redis-backed. The frontend has reconnection and visibility handling, but no persisted-state reconciliation contract specific to messaging.

### Events and invitations

`events.Event` is customer-owned and has lifecycle status (`DRAFT`, `SUBMITTED`, `WITHDRAWN`, `CLOSED`). `invitations.Invitation` links an event to a provider, has `PENDING`, `ACCEPTED`, `DECLINED`, `WITHDRAWN`, and `EXPIRED`, and has partial uniqueness for pending invitations. `respond_to_invitation` locks the invitation and records `responded_at`; accepted invitation state is sufficient as the authorization source for an event conversation, subject to event ownership, provider identity, active account, release policy, expiry, and blocks.

### Administration and privacy

`AdminAuditLog` is append-only and auditable, but its current action choices and triage queue do not provide a durable report entity or scoped report review workflow. `apps/network/privacy.py` currently validates introductory context only and rejects obvious direct contact sharing. It must be reused by messaging and reports with bounded normalization; it is not comprehensive DLP.

## 3. Identified gaps

| Requirement | Current support | Gap / risk |
|---|---|---|
| General versus event scope | Nullable `Conversation.event` | No explicit scope or authorization reference; nullable event can mix semantics. |
| Canonical general thread | Pair indexes only | No database uniqueness for one general thread. |
| Canonical event thread | Event FK only | No uniqueness on event/customer/provider and no invitation authorization reference. |
| Stable participant identity | Customer/provider FKs | No participant-role constraints or centralized policy result. |
| Request-attempt association | Connection only | Messages cannot prove which attempt authorized them. |
| Three-message quota | None | Count-then-create would race; introductory note is not a message row. |
| Idempotency | None | Network retries can duplicate messages and notifications. |
| Read state | One `is_read` per message | One participant reading can incorrectly affect the other; no durable conversation cursor. |
| Text-only policy | Attachment field and legacy upload path | Backend currently permits attachments. |
| Reporting | Admin audit only | No reporter/target/message/reason/review state entity. |
| Redis-backed SSE | Process-local queue | No cross-process delivery or Redis outage/recovery semantics. |
| Notification deduplication | Direct `Notification.objects.create` | No durable message-to-notification idempotency key. |

## 4. Proposed additive schema

### 4.1 Conversation

Add fields:

- `scope`: `GENERAL` or `EVENT`.
- `connection`: nullable FK to `CustomerConnection` for general context.
- `invitation`: nullable FK to accepted `Invitation` for event context.
- `current_request_attempt_id`: nullable UUID for the current general authorization context; historical messages retain their own attempt.
- `closed_at`/`closed_reason` only if needed by implementation; authorization state remains derived from domain records rather than copied as an authority.

Constraints:

- General rows require `scope=GENERAL`, `event IS NULL`, `invitation IS NULL`, and a customer/provider pair matching the connection.
- Event rows require `scope=EVENT`, non-null event and invitation, invitation event/provider/customer ownership matching the row.
- Partial unique constraint on `(customer, provider)` where `scope=GENERAL`.
- Partial unique constraint on `(event, provider)` where `scope=EVENT`.
- Check that customer and provider differ.

The existing nullable `event` data must be classified conservatively. Existing rows with `event IS NULL` can be mapped to general history only if the pair is valid. Existing event rows cannot be granted event authorization automatically; they require an explicit migration classification and remain read-only until an accepted invitation is verified.

### 4.2 ChatMessage

Add fields:

- `request_attempt_id`: nullable UUID, required for pending/general attempt-bound messages; nullable for accepted general and event messages where no current attempt is applicable.
- `idempotency_key`: bounded client-supplied opaque key, unique per conversation and sender.
- `ordinal`: monotonically assigned per conversation under lock for deterministic ordering.
- `message_kind`: `INTRODUCTORY_CONTEXT`, `TEXT`, or another minimal approved kind; do not duplicate introductory context without explicit audit semantics.
- `metadata` only for bounded non-authoritative audit metadata if required; no authorization state in JSON.

Remove or deprecate chat attachments from the messaging path. The legacy column can remain for historical preservation, but new message writes must reject attachment input and serializers must not expose attachment capability as an available messaging feature.

Constraints/indexes:

- unique `(conversation, sender, idempotency_key)` when the key is present.
- index `(conversation, created_at, id)` for pagination/order.
- index `(conversation, request_attempt_id, message_kind)` for quota counting.
- check nonempty normalized content and bounded length at application level, with a database-safe minimum if compatible with historical rows.
- sender must be one of the conversation participants through service authorization; a database cross-table check is not portable, so the service must lock and enforce it.

### 4.3 Participant read state

Add `ConversationReadState`:

- `conversation`
- `user`
- `last_read_message` nullable FK to `ChatMessage`
- `last_read_at`
- timestamps

Unique `(conversation, user)` and index `(user, last_read_at)`. This replaces global message `is_read` for new behavior while preserving historical fields for compatibility. Unread counts are derived per participant from the cursor, not from a shared boolean.

### 4.4 Durable reporting

Add `CommunicationReport`:

- reporter FK to `User`
- reported_user FK to `User`
- optional conversation FK
- optional message FK
- optional connection FK
- optional event FK
- category
- bounded description
- status (`OPEN`, `IN_REVIEW`, `RESOLVED`, `DISMISSED`)
- reviewer FK nullable
- review outcome/note fields
- created/reviewed timestamps
- dedupe key or unique active-report constraint appropriate to target

Add `CommunicationReportAudit` or extend the existing audit model only if the existing action/target model can represent every review transition without losing report ownership and scope. Preferred design is a report-specific immutable history table, with staff access explicitly permission-checked and all content access audited.

### 4.5 Notification deduplication

Add a nullable `source_type`/`source_id` pair or a dedicated `NotificationDelivery` record keyed by `(recipient, message)` for messaging notifications. The durable message remains authoritative; retrying the same idempotency key must not create a second notification.

## 5. ER diagram

```mermaid
erDiagram
  USER ||--o{ CUSTOMER_CONNECTION : customer
  USER ||--o{ CUSTOMER_CONNECTION : provider
  CUSTOMER_CONNECTION ||--o{ CUSTOMER_CONNECTION_TRANSITION : records
  CUSTOMER_CONNECTION ||--o{ CUSTOMER_CONNECTION_RESTRICTION : has
  EVENT ||--o{ INVITATION : receives
  USER ||--o{ INVITATION : provider
  CUSTOMER_CONNECTION ||--o{ CONVERSATION : authorizes_general
  INVITATION ||--o| CONVERSATION : authorizes_event
  EVENT ||--o{ CONVERSATION : scopes
  USER ||--o{ CONVERSATION : customer
  USER ||--o{ CONVERSATION : manager
  CONVERSATION ||--o{ CHAT_MESSAGE : contains
  USER ||--o{ CHAT_MESSAGE : sends
  CONVERSATION ||--o{ CONVERSATION_READ_STATE : has
  USER ||--o{ CONVERSATION_READ_STATE : reads
  CHAT_MESSAGE ||--o{ COMMUNICATION_REPORT : reported
  USER ||--o{ COMMUNICATION_REPORT : files
  USER ||--o{ COMMUNICATION_REPORT : reported_user
  COMMUNICATION_REPORT ||--o{ COMMUNICATION_REPORT_AUDIT : reviewed
```

## 6. Central authorization policy

Create one backend policy service with separate read and write decisions. It must return a capability object such as:

```json
{
  "can_read": true,
  "can_send": false,
  "can_report": true,
  "conversation_scope": "GENERAL",
  "communication_state": "READ_ONLY_DISCONNECTED",
  "remaining_pre_acceptance_messages": 0,
  "read_only_reason": "The connection is no longer active."
}
```

The policy evaluates authenticated identity, active status, role/profile eligibility, participant identity, current connection and request attempt, expiry, directional restrictions, event ownership, accepted invitation, event status, release flags, and report eligibility. Frontend visibility is advisory only.

| Situation | Customer send | Manager send | History |
|---|---:|---:|---|
| No relationship/event authorization | No | No | No, except separately authorized legacy history |
| Pending current attempt | Remaining quota | No | Yes |
| Accepted general | Yes | Yes | Yes |
| Declined/withdrawn/expired/disconnected | No | No | Authorized read-only |
| LEGACY_ACTIVE | No | No | Authorized read-only |
| Accepted invitation | Event-only | Event-only | Event-scoped |
| Unaccepted/revoked invitation | No | No | Existing authorized history only |
| Active directional block | No | No | Per approved history policy |
| Release disabled | No new writes | No new writes | Preserve authorized compatibility reads |

## 7. Quota, idempotency, and lock ordering

For a pending general send, use one transaction and lock in this order:

1. `CustomerConnection` by primary key.
2. Active `CustomerConnectionRestriction` rows for that connection in stable key order.
3. Canonical general `Conversation` row, creating it under the unique constraint if absent.
4. Existing message with `(conversation, sender, idempotency_key)`.
5. Count successful customer-originated pending-attempt messages for the locked `request_attempt_id`.
6. Persist message, read-state initialization, and notification atomically.

The service rechecks pending status, expiry, current attempt, block status, content/privacy validation, and quota while holding locks. A duplicate idempotency key returns the existing durable message and does not consume quota. With one allowance remaining, concurrent sends must yield exactly one new message and one conflict/exhaustion response. `transaction.on_commit` publishes only a minimal recipient-scoped event after commit.

Acceptance, withdrawal, expiry, disconnect, block, unblock, conversation resolution, and message send must use compatible connection-first lock ordering to reduce deadlocks. PostgreSQL concurrency remains a required unexecuted validation until an authorized local role is available.

## 8. Message and event lifecycle

1. Resolve canonical conversation by scope and authorized domain reference.
2. Read policy and expose capabilities.
3. Validate text, length, Unicode, attachment absence, contact privacy, rate limits, and idempotency.
4. Lock authoritative records and re-evaluate policy.
5. Persist message and durable notification in one transaction.
6. Commit.
7. Publish minimal Redis/SSE event.
8. Reconcile frontend from persisted API state after reconnect or duplicate delivery.

Event conversations are keyed to the event and accepted invitation/provider. They never create general acceptance, expose competing agencies, or grant access to other events. Revoked/withdrawn/expired event authorization blocks new writes while preserving permitted history.

## 9. Redis/SSE proposal

Replace the process-local `RealtimeEventBus` for messaging with a Redis-backed transient publisher/subscriber compatible with the existing SSE endpoint. PostgreSQL remains the source of truth. Redis payloads contain recipient-scoped event type plus conversation/message identifiers, not full message content. The SSE subscriber derives identity from the authenticated session and never trusts a user ID query parameter.

Required behavior:

- publish after commit only;
- heartbeat and bounded reconnect backoff;
- duplicate event tolerance;
- persisted conversation/unread reconciliation after reconnect;
- cleanup on logout, identity change, and stream close;
- committed messages survive Redis outage;
- no claim of exactly-once delivery;
- local cross-process Redis validation only if Redis is safely available.

## 10. API compatibility

Retain existing route families where possible, but route all writes through the centralized policy. Proposed additions/semantics:

- `GET /network/conversations/` — only authorized rows, bounded pagination, capability summary.
- `POST /network/conversations/resolve/` — resolve/create general or event conversation using authorized identifiers.
- `GET /network/conversations/<id>/` — authorized details and paginated messages.
- `POST /network/conversations/<id>/messages/` — text-only, idempotency key required or strongly recommended, 409 for quota/state conflict, 410 when release-disabled.
- `POST /network/conversations/<id>/read/` — participant-specific cursor update.
- `POST /network/messages/<id>/report/` — authorized message report.
- `POST /network/conversations/<id>/report-counterpart/` — authorized counterpart report.

Legacy conversation/message writes must remain disabled independently of secure connection flags and must not be enabled by `restricted_messaging`. Existing authorized compatibility reads may remain available according to release policy.

## 11. Migration and rollback strategy

No migration is generated at this checkpoint. After approval:

1. Add nullable additive fields/tables and indexes.
2. Backfill only deterministic scope/participant references; preserve UUIDs, timestamps, content, and existing event links.
3. Do not fabricate consent, invitation acceptance, request attempts, or read receipts.
4. Treat historical message attachments as preserved historical data; reject new attachments.
5. Create read cursors conservatively; do not mark unread history as read without evidence.
6. Add partial uniqueness only after auditing and resolving duplicate legacy threads through an explicit, reversible data review.
7. Test fresh migrations and populated synthetic historical migrations.
8. Roll back operationally through release disablement and preservation of additive data; do not destructively reverse history.

## 12. Alternatives considered

- **Reuse nullable `Conversation.event` only:** rejected; cannot enforce scope, invitation authorization, uniqueness, or event/customer ownership.
- **Frontend quota or Redis counter:** rejected; not authoritative or transactional.
- **One read boolean on `ChatMessage`:** rejected; not participant-specific.
- **Store reports in `AdminAuditLog.metadata`:** rejected as the sole store; lacks report ownership, state transitions, dedupe, and scoped review queries.
- **New WebSocket service:** rejected; existing SSE is the approved transport and Redis is sufficient for transient distribution.
- **Delete/recreate conversations on reconnection:** rejected; destroys durable history and breaks stable identity.

## 13. Explicit unresolved decisions

1. Repository-owner approval of the additive schema above.
2. Exact bounded message length and technical throttle thresholds.
3. Whether report review history is a dedicated table or a formally extended audit action model.
4. Treatment/presentation policy for historical messages that may contain contact details.
5. Availability of an authorized local PostgreSQL role/database for concurrency validation.
6. Availability of isolated browser contexts and Redis for real integration validation.
7. Exact Redis client/deployment configuration compatible with the current Django runtime.

## Approval gate

This proposal identifies required model, constraint, index, and migration changes. **No models, migrations, schema constraints, messaging endpoints, or frontend messaging implementation should be changed until the repository owner explicitly approves this proposal.**

## 14. Approved continuation corrections

The repository owner approved implementation through the Batch 05B continuation authorization. The following corrections supersede earlier provisional wording:

- The introductory note is represented exactly once and does **not** consume the three follow-up-message allowance.
- Follow-up quota is three customer-originated messages per current pending attempt; maximum pre-acceptance communication is one introductory note plus three follow-ups.
- Message content is text-only and limited to 2,000 Unicode code points.
- A durable customer–manager security pair is the lock/restriction boundary and does not imply consent, a connection, or messaging authorization.
- Canonical general and event conversation uniqueness is partial and excludes preserved noncanonical historical rows.
- New messages require idempotency keys, request-attempt or invitation provenance, and per-conversation ordinals.
- Participant-specific read cursors replace the global message read boolean for new behavior.
- Historical contact-bearing messages remain stored but require counterpart-facing redaction; historical chat attachments remain withheld.
- Reporting uses dedicated durable report and append-only audit records; report submission does not impose sanctions.
- Redis is transient cross-process delivery only. Database commit precedes publication, and Redis outage cannot invalidate a committed message.
- Approved initial technical limits are 30 message submissions/minute/account, 10 conversation resolutions/minute/account, 5 reports/hour/account, and 3 concurrent SSE streams/account.

The implementation phase is authorized. Database-enforced constraints, transactionally enforced service rules, serializer validation, and frontend presentation rules will remain explicitly distinguished in the implementation and final report.

## 15. Batch 05B.1 current architecture (superseding status)

The approval gate above is historical. The Batch 05B continuation authorized
implementation; this section is the current source of truth.

- `CommunicationPair(customer, manager)` is the pair-level synchronization and
  restriction boundary. It does not imply consent. Pair-level block/unblock
  routes cover event-only communication without a connection row.
- General authorization reads the current connection by customer/manager pair.
  `PENDING` is customer-originated only, `ACCEPTED` is two-way, and
  `LEGACY_ACTIVE`, disconnected, expired, declined, and withdrawn rows are
  read-only until fresh consent is accepted.
- Event authorization checks event ownership, manager identity, submitted event
  state, and any current accepted, unexpired invitation. It is not dependent on
  one obsolete invitation row.
- Partial unique constraints enforce one canonical general conversation per
  customer/manager pair and one canonical event conversation per event/manager.
  Historical duplicates remain preserved and noncanonical.
- Introductory context is materialized once and does not consume the three
  `PENDING_GENERAL` follow-ups. Pending sends require the current attempt UUID.
- New messages are text-only, limited to 2,000 Unicode code points, reject
  contact-sharing patterns, require bounded idempotency keys, store a payload
  fingerprint, and receive a transactionally allocated ordinal.
- `ConversationReadState` is authoritative for new unread calculations;
  `ChatMessage.is_read` is compatibility-only. Own messages are excluded.
- `Notification.source_message` and a conditional unique constraint provide
  durable recipient/message deduplication independent of Redis.
- Counterpart-facing historical content is serialized as
  `[Contact information hidden]` when contact information is detected; stored
  content is unchanged. Chat attachment fields are withheld and development
  media routing blocks `chat_attachments` paths.
- `CommunicationReport` and immutable application-level
  `CommunicationReportAudit` provide durable reporting and review evidence.
  Admin access requires explicit report permissions; reports do not sanction
  accounts automatically.
- Existing SSE remains the transport. When `HIDDENSTAGE_REDIS_URL` is
  configured, Redis recipient channels carry only event type and identifiers;
  commit precedes publication and publication failure cannot roll back a
  committed message. Local fallback is restricted to local runtime.
- Atomic Redis windows enforce 30 messages/minute/account, 10 resolutions/
  minute/account, 5 reports/hour/account, and three concurrent stream leases.
  Production fails closed when distributed coordination is unavailable.

Additive migrations are `network.0009`, `network.0010`, and `accounts.0006`.
Rollback is operational release disablement and preservation of additive data;
populated history is not destructively reversed. PostgreSQL concurrency,
Redis cross-process execution, and independent-browser execution remain
validation blockers where infrastructure is unavailable.
