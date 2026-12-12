# Batch 11 Production Release Blockers

## P0 blockers

- Rotate the previously exposed administrative credential.
- Revoke affected sessions and verify the old credential fails.
- Remove or remediate tracked dumps, backups, local databases and logs after owner approval, including historical exposure assessment.
- Complete production-shaped secret, host, cookie, storage and deployment verification.

## Infrastructure blockers

- Provision an isolated local PostgreSQL service for migration, trigger and concurrency evidence.
- Provision an isolated local Redis service for cross-process cache, recipient isolation and SSE evidence.
- Provision a local browser test server and synthetic accounts for independent-context responsive QA.
- Provision Java/Android tooling and an authorized emulator/device; use macOS/Xcode for iOS.

## Non-blocking deferrals

Persistent CRM, purchase orders/GST, payments, escrow, settlement, event execution, deferred provider workflows, messaging activation and AI recommendations remain out of scope.

This report does not constitute production approval.
