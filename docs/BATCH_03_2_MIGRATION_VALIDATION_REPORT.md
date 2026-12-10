# HiddenStage — Batch 03.2 Migration Validation Report

Date: 2026-12-06  
Scope: local/isolated development only. No production database was connected or migrated.

## Database safety

The repository is PostgreSQL-first in deployment, but the normal local test fallback is isolated in-memory SQLite. Migration validation used an explicit `DATABASE_URL=sqlite:///:memory:` process containing no customer records. No Neon endpoint, production credential, or shared database was used.

## Migration

Applied migration:

```text
hiddenstage-backend/apps/profiles/migrations/0011_corporate_identity.py
```

It adds organization classification and optional corporate fields to `Business`, designation/department to `BusinessRepresentative`, the nullable customer-profile business relationship, blank-compatible location draft fields, and the `business_type_active_idx` index. It contains no data migration, external API, destructive delete, event update, or fabricated backfill.

## Isolated migration result

Exact command:

```text
$env:DATABASE_URL='sqlite:///:memory:'
python manage.py migrate --noinput
```

Result: exit code 0. All migrations applied, including `profiles.0011_corporate_identity`.

The fresh isolated database contained zero pre-existing businesses, customer profiles, provider profiles, representatives, or events. Classification counts in this run were therefore all zero. Historical production-like classification/backfill was intentionally not run because no safe local historical database was available; existing rows remain `UNCLASSIFIED` until an approved deterministic data migration.

## Constraints and rollback

Existing constraints reused:

- unique `(business, user)` representative membership;
- one active primary representative per business;
- existing foreign-key ownership and `Event.customer` relation.

The migration is backward-compatible and reversible at the schema level, but a reverse migration could remove newly populated corporate fields. Recovery is therefore forward-fix or restore-from-backup on an isolated copy, not silent destruction. No rollback was executed against a persistent database.

## Validation status

- `python manage.py check`: passed, no issues.
- `python manage.py makemigrations --check --dry-run`: passed, no changes.
- Isolated migration: passed, exit 0.
- SQLite corporate API suite: passed, 6 tests.
- Full SQLite backend suite: passed, 279 tests, 3 skipped, exit 0.
- PostgreSQL migration/concurrency: unverified; no authorized local PostgreSQL service was available, and production access was prohibited.
