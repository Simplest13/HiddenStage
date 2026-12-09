# Batch 05B Messaging API Contract

Status: implemented locally; public release remains disabled. Every operation is authenticated and backend-authorized. Paths below are application-relative; the deployed API prefix is `/api/v1`.

## Release and resolution

New conversation and message writes require `restricted_messaging`. The public default is disabled and returns HTTP 410 for writes. Local-only activation requires `HIDDENSTAGE_LOCAL_RUNTIME=1`, `HIDDENSTAGE_LOCAL_MESSAGING_TEST=1`, an isolated database, and no remote infrastructure.

| Method and endpoint | Authorized role | Request | Relevant response / errors |
| --- | --- | --- | --- |
| `GET /network/conversations/` | Customer or manager participant | None | Canonical conversations with `scope`, `event`, safe preview, unread count, `other_user`, and capabilities. |
| `POST /network/conversations/` | Customer or manager | `provider_id`, `user_id`, or `username`, plus optional `event_id`; the server maps the supplied counterpart identifier according to the authenticated role | Resolves general pending/accepted conversation or accepted event-invitation conversation. 410 disabled, 403 unauthorized event/general relationship, 404 unknown target. |
| `GET /network/conversations/<id>/` | Conversation participant | None | `{conversation, messages}`; counterpart contact data is redacted and attachments are withheld. Unauthorized access is 404/403. |

General resolution requires a current customer-manager connection. Event resolution requires the customer-owned event, matching manager invitation, `ACCEPTED`, unexpired invitation, submitted event, and no unauthorized pair access. Event resolution does not require general connection acceptance and does not create general consent.

## Capabilities and communication

Conversation capabilities include `can_read`, `can_send`, `can_report`, `can_block`, `can_unblock`, `pair_action_id` (only for an authorized participant), `conversation_scope`, `communication_state`, `remaining_pre_acceptance_messages`, and `current_request_attempt_id` where applicable. The frontend must use these values rather than infer authorization from connection records.

Pending general communication permits one materialized introductory context plus three customer follow-up messages for the current request attempt. The manager cannot reply before acceptance. Accepted general communication is two-way. Accepted event invitations permit event-only communication. Disconnected, blocked, declined, expired, legacy-active, or revoked authorization is read-only where history remains authorized.

| Method and endpoint | Authorized role | Request | Relevant response / errors |
| --- | --- | --- | --- |
| `POST /network/conversations/<id>/messages/` | Participant with `can_send` | JSON `{content, idempotency_key, request_attempt_id?}` or `Idempotency-Key` header | Created/returned `ChatMessage`; 400 validation, 403 policy denial, 409/conflict semantics, 410 release-disabled. Text-only, max 2,000 Unicode code points, contact-sharing validation. |
| `POST /network/conversations/<id>/read/` | Participant | JSON `{ordinal}` | Participant-scoped monotonic cursor. Invalid or foreign ordinal is 400. |

Retries with the same idempotency key and identical content return the existing message without consuming quota or creating a duplicate notification. Reusing a key for edited content is rejected. Pending sends require the current request-attempt UUID; stale or missing attempts are rejected.

## Reporting

`POST /network/conversations/<id>/reports/` is available to an authorized participant with `can_report`, including read-only and blocked history. Body: `{message_id?, reported_user_id?, category, description?}`. Categories are `HARASSMENT`, `CONTACT_SHARING`, `SPAM`, and `OTHER`; descriptions are bounded to 2,000 characters. A message report must target a counterpart-authored message. Counterpart reports must target the authenticated conversation counterpart. Duplicate open/in-review reports return the existing report. HTTP 400 covers category, target, message, and description validation; HTTP 403 covers unauthorized conversation/message; HTTP 429 represents the technical report limit. Reporter identity is not returned to the counterpart.

Authorized staff review uses the existing permission-controlled Django admin for `CommunicationReport`; evidence views and status changes append `CommunicationReportAudit` records. No separate reporting subsystem is introduced.

## Pair-level blocking

| Method and endpoint | Authorized role | Request | Relevant response / errors |
| --- | --- | --- | --- |
| `POST /network/conversations/<id>/block/` | Authorized conversation participant | `{}` | Resolves the canonical conversation to its communication pair, blocks the authenticated participant's pair restriction, and returns action confirmation. |
| `POST /network/conversations/<id>/unblock/` | Participant who created the active restriction | `{}` | Removes only that participant's own pair restriction. 403 if absent or unauthorized. |

The response capabilities expose `can_block`, `can_unblock`, and an opaque `pair_action_id`; internal restriction ownership is not exposed. Pair blocking overrides new communication in both general and event scopes while preserving authorized history and reporting. Unblocking does not restore consent or create authorization. Existing pair-level services remain the authority.

## Privacy, limits, and realtime

Counterpart-facing history and latest previews redact bounded contact information. Historical attachments are withheld and messaging has no attachment submission or download path. Technical limits are 30 message submissions/minute/account, 10 conversation resolutions/minute/account, 5 reports/hour/account, and 3 concurrent SSE streams/account.

`GET /network/stream/` is authenticated SSE. Messages persist before publication. The frontend treats `message.created`/`chat_message` as a refresh signal, reconciles by server message ID, tolerates duplicate signals, and retains only explicitly pending local drafts during reconciliation. Redis/SSE live delivery remains an infrastructure validation concern, not a frontend authorization source.
