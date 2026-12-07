# Batch 05B.1 Messaging Security Test Matrix

| Requirement | Implementation | Coverage/evidence | Classification |
|---|---|---|---|
| Pair synchronization and directional restrictions | `network.models.CommunicationPair`, `connection_services.py`, `messaging_policy.py` | Existing lifecycle suite; focused policy tests; pair-only block route | IMPLEMENTED BUT UNVERIFIED for PostgreSQL races |
| Canonical general/event conversations | `Conversation` partial unique constraints; `resolve_conversation` | Migration/check tests; idempotent resolution tests | IMPLEMENTED AND TESTED locally |
| Event-only authorization | Invitation checks in `capabilities`, `resolve_conversation`, `send_message` | Existing invitation fixtures; focused authorization path | IMPLEMENTED BUT UNVERIFIED cross-account browser |
| Intro + three pending follow-ups | `messaging_policy.py` | `test_intro_is_materialized_once_and_excluded_from_three_followups` | IMPLEMENTED AND TESTED |
| Stale attempt protection | `send_message(request_attempt_id=...)` | `test_stale_pending_attempt_is_rejected` | IMPLEMENTED AND TESTED |
| Text-only 2,000-code-point messages/contact rejection | Policy validator and frontend composer | Focused content tests; frontend typecheck | IMPLEMENTED AND TESTED locally |
| Idempotency and ordinal uniqueness | `ChatMessage` constraints/service | `test_idempotent_retry_does_not_duplicate_message_or_notification` | IMPLEMENTED AND TESTED locally; PostgreSQL race BLOCKED |
| Durable notification deduplication | `Notification.source_message`, conditional unique constraint | Migration/check evidence; focused notification assertion | IMPLEMENTED AND TESTED locally |
| Participant read state/unread counts | `ConversationReadState`, serializers, read endpoint | `test_read_cursor_is_participant_specific_and_monotonic` | IMPLEMENTED AND TESTED locally |
| Historical contact redaction | `privacy.py`, `ChatMessageSerializer`, preview serializer | `test_contact_content_is_rejected_and_history_is_redacted` | IMPLEMENTED AND TESTED locally; DLP is intentionally bounded |
| Historical attachment withholding | Serializer plus blocked development media path | Static route inspection; no direct chat download route | IMPLEMENTED BUT UNVERIFIED against external storage deployment |
| Reporting and review audit | `CommunicationReport`, immutable audit model, permissioned admin | Model/check evidence; review path inspection | PARTIALLY IMPLEMENTED: browser/admin workflow pending |
| Redis SSE distribution | `network.events.RealtimeEventBus` Redis adapter | Code-level adapter; no authorized local Redis | IMPLEMENTED BUT UNVERIFIED cross-process |
| Distributed technical limits | `technical_limits.py` Redis Lua/windows/leases | Local fallback code; no Redis execution | IMPLEMENTED BUT UNVERIFIED cross-process |
| Realtime session/revocation recovery | Existing authenticated SSE plus persisted reconciliation | Frontend type/build; independent browser unavailable | PARTIALLY IMPLEMENTED |
| Customer/manager/event UI | `CustomerNetworkPage`, capability/read/retry integration | Frontend typecheck only in this closure pass | PARTIALLY IMPLEMENTED |
| Workspace sidebar defect | Existing workspace layout | No new browser journey executed | NOT IMPLEMENTED/UNVERIFIED |
| Populated migration | `network.0009` backfill; additive `accounts.0006`, `network.0010` | Fresh isolated migration passed; populated migration suite pending | IMPLEMENTED BUT UNVERIFIED |
| PostgreSQL concurrency | Executable project tests can target PostgreSQL | Local role authentication blocker from Batch 05A.2 | INFRASTRUCTURE BLOCKED |
| Independent-browser journeys | Browser tooling limitation documented | Shared-cookie contexts only | INFRASTRUCTURE BLOCKED |

## Safety and release assertions

- Default public `restricted_messaging` remains false.
- Secure connection enablement does not enable messaging.
- No remote Neon, production database, production Redis, deployment, or public activation was performed.
- SQLite results are not treated as proof of PostgreSQL locking correctness.
