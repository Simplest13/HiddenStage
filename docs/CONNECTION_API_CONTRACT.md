# Secure Customer–Manager Connection API Contract

## Release gate

All endpoints below require `secure_customer_manager_connections=true` in the backend release configuration. The default is `false`. Messaging, quotation actions, and the legacy immediate-active mutation remain separate and disabled.

## Endpoints

### `GET /api/v1/network/connection-requests/`

- Authentication: required.
- Authorization: eligible customer or provider account; returns only relationships where the authenticated user is customer or provider.
- Response: `200` with privacy-safe `CustomerConnection` objects containing relationship ID, provider agency summary, lifecycle state, request attempt metadata, bounded notes, timestamps, and generic `is_restricted`.
- Errors: `403` for an account type that cannot access the lifecycle; `410` when the flag is disabled.

### `POST /api/v1/network/connection-requests/`

- Authentication: required eligible, verified, complete corporate customer.
- Payload: `{ "manager_id": "<user-or-provider-profile-uuid>", "notes": "optional, max 1000 characters" }`.
- Behavior: creates or reuses the one durable pair row as `PENDING`; sends one manager notification; never creates a conversation.
- Response: `201` for a new attempt, `200` for an existing unexpired pending attempt.
- Errors: `400` invalid target/notes; `403` ineligible customer or restricted pair; `409` declined or otherwise incompatible state; `410` disabled.

### `POST /api/v1/network/connection-requests/<connection_id>/accept/`

### `POST /api/v1/network/connection-requests/<connection_id>/decline/`

- Authentication: required.
- Payload: `{ "request_attempt_id": "<current-attempt-uuid>" }`.
- Authorization: only the target eligible manager may decide a pending request.
- State prerequisite: `PENDING` and not expired.
- Response: `200` with the updated relationship; `409` for stale, expired, or non-pending attempts.
- Errors: `400` missing/malformed attempt ID; `403` unauthorized/restricted; `410` disabled.

### `POST /api/v1/network/connection-requests/<connection_id>/withdraw/`

- Authentication: required requesting customer.
- Payload: current `request_attempt_id` required.
- State prerequisite: `PENDING`.
- Response: `200` with `WITHDRAWN`; `409` for stale or non-pending attempts.

### `POST /api/v1/network/connection-requests/<connection_id>/disconnect/`

- Authentication: required relationship participant.
- State prerequisite: `ACCEPTED` or `LEGACY_ACTIVE`.
- Response: `200` with `DISCONNECTED`; the relationship row and commercial records remain.

### `POST /api/v1/network/connection-requests/<connection_id>/block/`

- Authentication: required relationship participant.
- Behavior: creates a directional active restriction. Pending, accepted, and legacy relationships become `DISCONNECTED`; terminal rows may still receive a restriction.
- Response: `200` with a privacy-safe relationship representation. Blocker identity and restriction internals are not serialized.

### `POST /api/v1/network/connection-requests/<connection_id>/unblock/`

- Authentication: required owner of that directional restriction.
- Behavior: removes only the caller’s active restriction; never restores acceptance.
- Errors: `403` if the restriction belongs to another participant/relationship; `410` disabled.

## Legacy endpoint contract

- `POST /api/v1/network/connections/connect/`: always `410 Gone`.
- `DELETE /api/v1/network/connections/<provider_id>/`: always `410 Gone`.
- Conversation/message creation remains `410 Gone` under the existing messaging release policy.

## Privacy contract

Counterpart responses do not expose email, phone, address, PIN, social handles, verification documents, financial data, team permissions, restriction ownership, or unrelated event information. Notes are bounded to 1000 characters and rendered as text. No comprehensive contact-sharing/DLP guarantee is claimed.
