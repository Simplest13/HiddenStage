# Customer–Manager Connection Schema Proposal

**Batch:** 05A — Secure Customer–Manager Connection Lifecycle  
**Status:** Conditionally approved and implemented locally; public activation remains disabled  
**Database policy:** Local-only implementation. No remote Neon, production database, real customer record, or raw SQL was used.

## 1. Existing schema

The existing `CustomerConnection` model is:

- UUID primary key inherited from `UUIDModel`.
- `customer` and `provider` foreign keys to `accounts.User`, both `CASCADE`.
- `notes` free-text field.
- `created_at` and `updated_at` inherited from `TimeStampedModel`.
- Unique `(customer, provider)` constraint and provider/customer index.
- No lifecycle state, initiator, consent evidence, decision actor, disconnect metadata, block metadata, or transition history.

The current endpoint creates the row immediately with `get_or_create`, creates a `Conversation` immediately, sends a notification immediately, and publishes realtime events. Disconnect deletes the row. This is incompatible with consent-based pending/accept/decline/withdraw behavior and cannot be safely extended by changing only serializers or frontend state.

Related existing models remain separate:

- `NetworkInvitation` / `NetworkAssociation` model manager–worker relationships.
- `Conversation` / `ChatMessage` model messaging and historical messages.
- `Business`, `BusinessRepresentative`, `CustomerProfile`, and `ProviderProfile` model business identity and representation.

## 2. Proposed schema

Extend `CustomerConnection` as the single customer–manager relationship system. Do not create a second connection table.

### CustomerConnection fields

| Field | Type | Nullability | Purpose |
|---|---|---:|---|
| `customer` | FK `User` | not null | Eligible customer account; existing field |
| `provider` | FK `User` | not null | Eligible manager account; existing field, retained for API compatibility |
| `status` | constrained choice | not null | `PENDING`, `ACCEPTED`, `DECLINED`, `WITHDRAWN`, `EXPIRED`, `DISCONNECTED`, or compatibility-only `LEGACY_ACTIVE` |
| `initiated_by` | constrained choice | nullable | `CUSTOMER` in Phase 1; `NULL` when historical evidence is absent; future `MANAGER` only after policy approval |
| `notes` | text, max validated at API boundary | blank | Existing introductory context field; no private contact guarantee |
| `decision_at` | datetime | nullable | Acceptance/decline timestamp |
| `decision_actor` | FK `User`, `SET_NULL` | nullable | Account that accepted or declined |
| `disconnected_at` | datetime | nullable | Explicit disconnect timestamp |
| `disconnected_by` | FK `User`, `SET_NULL` | nullable | Account that disconnected |
| `legacy_source` | constrained choice | not null | `EXPLICIT_REQUEST` or `LEGACY_IMMEDIATE_ACTIVE`; preserves historical consent uncertainty without pretending it was explicit |
| `request_attempt_id` | UUID | not null | Stable identity for the current request attempt |
| `request_sequence` | positive integer | not null | Monotonic attempt number for the durable pair |
| `request_created_at` | datetime | not null | Timestamp for the current attempt; historical rows backfill from original `created_at` |
| `request_expires_at` | datetime | nullable | 14-day deadline for pending attempts |
| `created_at` / `updated_at` | inherited datetime | not null | Durable relationship creation and last update; not reused as an attempt timestamp |

`LEGACY_ACTIVE` is a compatibility-only state for existing immediate-active rows whose consent evidence does not exist. It is not an accepted state, cannot be newly created, cannot enable messaging, and cannot be automatically converted to `ACCEPTED`. Historical `initiated_by`, decision actor, and decision timestamps remain unknown/null unless evidence exists. Product approval is required for any future legacy re-consent or continued non-commercial access policy.

### Directional blocking

Blocking should not be encoded as a shared relationship status. Add a supporting, directional restriction model tied to the existing connection:

`CustomerConnectionRestriction`

- `id` UUID primary key.
- `connection` FK to `CustomerConnection`, `CASCADE` in the local implementation because relationship deletion is disabled at the legacy API.
- `blocker` FK to `User`, `CASCADE`.
- `blocked_party` FK to `User`, `CASCADE`.
- `status`: `ACTIVE` or `REMOVED`.
- `created_at`, `removed_at`, `removed_by`.
- Unique active restriction on `(connection, blocker, blocked_party)`.

The API must expose only a generic restricted/unavailable result to the counterpart. The blocker may remove only their own restriction; staff access requires a separate authorization path. Removing a restriction must not restore an accepted relationship.

### Transition audit

Add an immutable `CustomerConnectionTransition` model rather than overloading `AdminAuditLog`:

- `id` UUID primary key.
- `connection` FK, `SET_NULL` with an immutable UUID snapshot retained for audit continuity.
- `actor` FK `User`, nullable for approved system expiry transitions.
- `previous_status` and `new_status` constrained choices.
- `action` constrained choice (`REQUESTED`, `ACCEPTED`, `DECLINED`, `WITHDRAWN`, `EXPIRED`, `DISCONNECTED`, `BLOCKED`, `UNBLOCKED`).
- approved metadata JSON, with no contact details or message body; application-level update rejection enforces immutability.
- `created_at` immutable timestamp.

`AdminAuditLog` remains the internal administrative audit surface. The transition table is required because ordinary relationship actors and state transitions need structured, immutable history, while the current admin action choices and generic target fields do not provide a safe lifecycle contract.

## 3. Mermaid ER diagram

```mermaid
erDiagram
    USER ||--o| CUSTOMER_PROFILE : owns
    USER ||--o| PROVIDER_PROFILE : owns
    CUSTOMER_PROFILE }o--o| BUSINESS : represents
    PROVIDER_PROFILE }o--o| BUSINESS : represents
    BUSINESS ||--o{ BUSINESS_REPRESENTATIVE : has
    USER ||--o{ CUSTOMER_CONNECTION : customer
    USER ||--o{ CUSTOMER_CONNECTION : manager
    CUSTOMER_CONNECTION ||--o{ CUSTOMER_CONNECTION_RESTRICTION : has
    USER ||--o{ CUSTOMER_CONNECTION_RESTRICTION : blocks
    USER ||--o{ CUSTOMER_CONNECTION_RESTRICTION : restricted_party
    CUSTOMER_CONNECTION ||--o{ CUSTOMER_CONNECTION_TRANSITION : records
    USER ||--o{ CUSTOMER_CONNECTION_TRANSITION : acts
    CUSTOMER_CONNECTION ||--o{ CONVERSATION : historical_only
    CONVERSATION ||--o{ CHAT_MESSAGE : contains
```

## 4. Mermaid state diagram

```mermaid
stateDiagram-v2
    [*] --> PENDING : customer request
    PENDING --> ACCEPTED : eligible manager accepts
    PENDING --> DECLINED : eligible manager declines
    PENDING --> WITHDRAWN : customer withdraws
    PENDING --> EXPIRED : deadline enforced by backend
    PENDING --> DISCONNECTED : participant blocks; audited cancellation
    ACCEPTED --> DISCONNECTED : participant disconnects
    ACCEPTED --> DISCONNECTED : participant blocks
    LEGACY_ACTIVE --> DISCONNECTED : explicit disconnect or block
    LEGACY_ACTIVE --> PENDING : approved fresh-consent request
    DECLINED --> [*]
    WITHDRAWN --> [*]
    EXPIRED --> [*]
    DISCONNECTED --> [*]
```

Blocking is a separate directional restriction. It terminates `ACCEPTED`, `PENDING`, or `LEGACY_ACTIVE` relationship privileges through an audited transition and never restores acceptance when removed. Two independent active restrictions may coexist.

## 5. Constraints and indexes

Required database constraints:

- Unique `(customer, provider)` remains, preserving one durable historical relationship row per pair; request attempts are distinguished by `request_attempt_id` and `request_sequence`, not parallel relationship rows.
- Check customer and provider are different users.
- Check `status`, `initiated_by`, and `legacy_source` values.
- Check `decision_at` / `decision_actor` are present together for manager decisions; withdrawal/expiry/disconnect metadata is validated by the transition service because the durable row can retain an earlier decision while later becoming disconnected.
- Check `disconnected_at` / `disconnected_by` are present together for disconnect transitions.
- No redundant partial relationship uniqueness index is added; the existing full pair uniqueness is authoritative.
- Partial unique index for one active directional restriction per `(connection, blocker, blocked_party)`.
- Index `(provider, status, created_at)` for manager inboxes.
- Index `(customer, status, created_at)` for customer relationship views.
- Index `(connection, created_at)` for transition history.

## 6. Historical data compatibility

Existing rows have no stored consent evidence. The migration must:

1. Preserve every existing `CustomerConnection` row and ID.
2. Set `legacy_source=LEGACY_IMMEDIATE_ACTIVE`.
3. Set compatibility-only `status=LEGACY_ACTIVE`, never `ACCEPTED`.
4. Backfill `request_created_at` from the original relationship `created_at`; leave `initiated_by`, decision actor, and decision timestamps unknown/null.
5. Avoid creating new conversations, notifications, or consent claims.
6. Preserve existing conversations, messages, commitments, events, quotations, invoices, attachments, and audit evidence.
7. Keep historical reads limited to authorized participants and approved privacy fields.
8. Disable new mutations against legacy rows until a product-approved re-consent policy exists.

Historical conversation access needs a separate approved policy. Existing conversation detail is participant-scoped and currently readable even while new conversation/message writes return `410`; Batch 05A must not silently broaden or delete that access.

## 7. Data migration strategy

The approved additive migration is implemented locally. The safe sequence is:

1. Add nullable compatibility columns and supporting tables.
2. Backfill existing rows to `LEGACY_ACTIVE` / `LEGACY_IMMEDIATE_ACTIVE` in a transaction, without contacting or fabricating consent.
3. Add validation and indexes after backfill.
4. Make required fields non-null only after the backfill is verified.
5. Keep the legacy immediate-active endpoint disabled throughout.
6. Add rollback migration that removes only newly added structures and restores the pre-migration model state; never delete relationship or commercial records.

The migrations have been tested on an isolated local SQLite database for shape compatibility. An authorized local PostgreSQL instance is still required for lock/index/concurrency validation.

## 8. PostgreSQL concurrency implications

Relationship transitions must use `transaction.atomic()` plus `select_for_update()` on the single `CustomerConnection` row. Request creation must handle the pair uniqueness race and return a conflict or idempotent existing-pending response according to approved API policy. Acceptance, decline, withdrawal, disconnect, and block must re-check current state while holding the row lock.

SQLite test execution does not prove PostgreSQL row-lock behavior. PostgreSQL validation is a release blocker if no authorized local instance is available.

## 9. API compatibility and privacy

The existing `/network/connections/` namespace should be reused, but the immediate-active `POST /network/connections/connect/` contract must remain `410 Gone` until the secure lifecycle flag is separately enabled. A future Phase 1 API should derive the customer from the authenticated session and accept only a validated eligible manager/agency target plus optional bounded introductory context.

Serializers must return relationship state and approved agency summary only. They must never return email, phone, address, PIN, social handles, verification documents, internal business metadata, block identity, or private conversation metadata to the counterpart.

## 10. Approval request

The conditional approval granted for Batch 05A authorized additive model edits, migrations, lifecycle services, and frontend wiring only against an isolated local database. Public release and messaging remain disabled.

**Approval status: CONDITIONALLY APPROVED — LOCAL IMPLEMENTATION COMPLETE; POSTGRESQL/RELEASE VALIDATION PENDING.**
