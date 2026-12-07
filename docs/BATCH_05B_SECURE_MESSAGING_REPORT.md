# Batch 05B Secure Messaging Report

## A–B. Summary and policy

Batch 05B implementation has begun under the approved continuation authorization. The approved policy is one optional introductory note plus three customer follow-up messages per pending attempt, 2,000 Unicode code-point text messages, accepted-invitation event messaging, read-only history after disconnection, fresh consent for `LEGACY_ACTIVE`, protected contact information, and durable reporting.

## C–F. Architecture and schema

Implemented additively in `network` migration 0009:

- durable customer-manager `CommunicationPair` synchronization boundary;
- explicit conversation scope and canonical classification;
- request-attempt/invitation message provenance;
- idempotency key, payload fingerprint, and per-conversation ordinal;
- participant-specific `ConversationReadState`;
- `CommunicationReport` and append-only `CommunicationReportAudit`;
- indexes and partial uniqueness for canonical conversations, message ordinals, idempotency, read state, and reports.

Historical records are preserved. Migration backfills pairs and deterministic message ordinals and marks duplicate conversation rows noncanonical; no consent, invitation acceptance, or read receipts are fabricated.

## G–M. Authorization and persistence

Centralized `messaging_policy.py` governs conversation resolution, pending quota, accepted general messaging, event authorization, idempotency, read cursors, and reporting. Message writes reject attachments, empty content, over-length content, unauthorized participants, stale/blocked relationships, and invalid event authorization. Notifications are created transactionally; local realtime publication is registered after commit.

Historical chat attachments are retained in storage but withheld from serializers. Contact validation reuses the existing privacy boundary; historical redaction and full Redis delivery remain incomplete.

## N. Realtime and rate limits

The existing SSE endpoint remains available and authenticated. Its current event bus is process-local; Redis-backed cross-process delivery, outage recovery, and distributed stream limits are **BLOCKED/NOT YET VERIFIED** because no authorized local Redis instance is configured. No remote Redis was accessed.

## O–Q. Frontend and workspace

The existing messaging API client now sends idempotency keys and exposes read/report operations. The existing workspace messaging surface remains release-gated and reuses current components. Responsive/accessibility and the verified sidebar viewport defect require dedicated browser validation and are not claimed complete here.

## R–V. Validation

- Isolated migration: passed on SQLite.
- Django check: passed.
- Migration drift check: passed.
- Backend full regression before Batch 05B.1: **296 discovered, 293 passed, 0 failed, 3 skipped**.
- Batch 05B.1 closure regression: **301 discovered, 298 passed, 0 failed, 3 skipped**.
- Frontend regression: **13 files, 63 tests passed; typecheck, lint, and production build passed**. Lint reports existing warnings, including messaging-page React effect/memoization warnings.
- PostgreSQL concurrency: blocked by prior local role authentication failure.
- Independent-account browser validation: blocked by the previously observed shared-cookie browser context limitation.
- Redis cross-process validation: blocked; no authorized local Redis configured.

## W–AB. Release, blockers, and verdict

Public flags remain disabled. No production, remote Neon, deployment, or public messaging activation occurred. The implementation is **conditionally implemented** pending Redis-backed delivery, independent browser contexts, PostgreSQL concurrency validation, historical redaction verification, responsive/accessibility validation, and final frontend regression.

Batch 05C remains read-only and was not started.
