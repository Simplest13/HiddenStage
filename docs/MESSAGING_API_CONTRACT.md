# Batch 05B Messaging API Contract

**Status:** Local implementation, public release disabled.

## Release behavior

All new conversation and message writes require `restricted_messaging`. The default release configuration returns HTTP 410 for writes. Local development may enable it only with `HIDDENSTAGE_LOCAL_RUNTIME=1`, `HIDDENSTAGE_LOCAL_MESSAGING_TEST=1`, and an isolated local database. Secure connections do not implicitly enable messaging.

## Endpoints

### Conversations

- `GET /api/v1/network/conversations/` — returns only authenticated participant conversations with `scope`, `is_canonical`, latest safe preview, unread compatibility count, and backend capabilities.
- `POST /api/v1/network/conversations/` — resolves a canonical general conversation or an accepted-invitation event conversation. Body: `{ "provider_id": "UUID", "event_id": "UUID?" }`.
- `GET /api/v1/network/conversations/<id>/` — returns authorized history. Historical chat attachments are withheld.
- `POST /api/v1/network/conversations/<id>/read/` — body `{ "ordinal": 12 }`; only the authenticated participant's forward cursor is updated.

### Messages

- `POST /api/v1/network/conversations/<id>/messages/` — text-only durable message submission.
- Body: `{ "content": "...", "idempotency_key": "opaque-key" }`.
- `Idempotency-Key` header is also accepted.
- Maximum content length is 2,000 Unicode code points.
- Attachments are rejected.
- Duplicate key plus identical payload returns the existing message; duplicate key plus different payload is a conflict.
- Pending general follow-ups are customer-only and limited to three per current request attempt. The introductory note is represented separately and does not consume this allowance.

### Reporting

- `POST /api/v1/network/conversations/<id>/reports/` — authorized participant report. Body may contain `message_id`, `reported_user_id`, `category`, and bounded `description`.
- Reports are durable and auditable. Reporter identity is not returned to the counterpart.

## Authorization

Authorization is backend authoritative. The capability object includes `can_read`, `can_send`, `can_report`, `conversation_scope`, `communication_state`, and pending allowance where applicable. General writes require current accepted consent or the current customer pending attempt. Event writes require an accepted, unexpired invitation for the event/customer/manager. Directional blocks override all new writes.

## Persistence and realtime

Messages persist before any realtime publication. Each new message stores authorization context, request-attempt or invitation provenance, idempotency fingerprint, and conversation ordinal. When `HIDDENSTAGE_REDIS_URL` is configured, SSE uses authenticated recipient-scoped Redis channels carrying only event type and conversation/message identifiers. A post-commit Redis failure does not turn a committed message into a failed request.

## Current compatibility and failure semantics

- Pending sends require `request_attempt_id` matching the current pending connection attempt; stale or missing context is rejected.
- Capability responses include `remaining_pre_acceptance_messages` and `current_request_attempt_id` when applicable.
- Read cursors are participant-specific, monotonic, and conversation-scoped. Invalid ordinals are rejected.
- Same idempotency key plus same payload returns the existing message without consuming quota or creating a duplicate notification; a different payload is rejected.
- Historical counterpart-facing contact-bearing content is represented by `[Contact information hidden]`; original content and attachments are not returned.
- Reports target only the authenticated counterpart; duplicate open/in-review reports return the existing report. Reporting remains available after disconnection or blocking when history is authorized.
- Technical limits are 30 messages/minute/account, 10 resolutions/minute/account, 5 reports/hour/account, and three concurrent SSE streams/account. Redis failure fails closed in production for new abuse-sensitive operations; local fallback requires local runtime.
- Reconnect uses bounded backoff and persisted API reconciliation. Redis Pub/Sub provides no replay or exactly-once guarantee; duplicate signals are tolerated.
- Legacy immediate-active mutations and all messaging writes remain disabled by default. Secure connection enablement does not enable messaging.
