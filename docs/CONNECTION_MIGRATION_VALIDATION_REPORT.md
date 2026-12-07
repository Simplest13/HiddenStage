# Connection Migration Validation Report

## Scope

Validated additive network migrations `0007_secure_customer_manager_connections` and `0008_connection_consistency`. No remote or production database was accessed.

## Safety procedure

Database commands used an empty `DJANGO_ENV_FILE`, `HIDDENSTAGE_LOCAL_RUNTIME=1`, and an explicitly selected isolated SQLite path. Effective engine/target verification reported:

`sqlite /C:/Users/Admin/AppData/Local/Temp/hiddenstage-batch05a1-runtime.sqlite3`

Fresh migration and `makemigrations --check --dry-run` passed. A dedicated migration-executor test starts from network migration 0006, creates synthetic users, a historical relationship, conversation, and message, applies 0007/0008, and verifies:

- relationship UUID unchanged;
- `LEGACY_ACTIVE` and `LEGACY_IMMEDIATE_ACTIVE` backfill;
- initiator, decision actor, and decision timestamp remain null;
- no transition is fabricated;
- conversation and message remain intact.

Test result: `1 test, OK`.

## PostgreSQL blocker

The local PostgreSQL 18 Windows service is running and `pg_isready` reports `127.0.0.1:5432 - accepting connections`. The repository-configured `hiddenstage` role authentication failed, so no dedicated PostgreSQL database was created and no existing database was modified. No remote fallback was attempted.

Batch 05A.2 retains this blocker and adds commercial event/invitation fixtures to the SQLite migration test. The migration preserves relationship history, conversation/message rows, Event, and Invitation records without fabricating consent; see [`BATCH_05A_2_TARGETED_VALIDATION_REPORT.md`](./BATCH_05A_2_TARGETED_VALIDATION_REPORT.md).

## Rollback policy

Before use, an additive migration can be reversed only on an isolated database after checking that no lifecycle rows require the new history. After lifecycle use, rollback must be operational (disable the feature and preserve rows/history), not a destructive schema reversal. Dropping lifecycle tables or deleting relationship history is not an approved rollback.
