# Batch 11 Security Hardening Report

## Findings

- **P0 BLOCKED:** An exposed historical administrative credential remains an owner-controlled rotation and session-revocation action. No secret value is reproduced here.
- **P0 BLOCKED:** Tracked repository history contains database dumps/backups, local SQLite artifacts and logs. They require owner-approved removal/history remediation; no deletion or history rewrite was performed.
- **High corrected:** Django `cached_db` could serve an expired session from process cache without rechecking the database. [session_backend.py](../hiddenstage-backend/apps/core/session_backend.py) now validates authoritative expiry before accepting cached data.
- **Medium corrected:** The local-runtime guard hard-coded a stale virtualenv. [verify-local-runtime-guards.py](../scripts/infra/verify-local-runtime-guards.py) now uses the invoking or explicitly supplied verified interpreter.
- **Medium corrected:** Administration customer listing performed an N+1 representative lookup. The queryset now prefetches active representatives and users.

## Executed evidence

- `apps.accounts.test_batch11_security`: 13/13 passed, including administrator authentication, expired/deleted cached sessions, cache/database outage behavior, logout and password-reset session invalidation.
- The custom session backend’s controlled query measurement was `custom=1` versus Django cached-db `0` on a warm cache; the extra authoritative expiry check is the intentional security tradeoff.
- Authentication user-cache outage fallback was exercised against the database-backed user record; database failure does not permit cached authentication.
- Existing account, attachment, upload, network, invitation and release-restriction suites: passed within the focused security run.
- Full Django regression counts are recorded from the final post-change run in the completion report.
- Frontend auth/cache/admin/theme/route suite: 5 files, 31 tests passed.
- Local runtime guard: `LOCAL_RUNTIME_GUARDS_PASS`.
- Deployment check: exit 0 with 57 schema/configuration warnings; these remain documented production hardening work, not a clean production approval.

## Owner action checklist

1. Rotate the exposed administrative password and any related administrative credentials.
2. Revoke all sessions for the affected account and confirm the old credential fails.
3. Update deployment secret stores and redeploy through the approved path.
4. Remove tracked dumps, backups, logs, SQLite artifacts and any sensitive historical blobs after owner approval; assess repository history exposure.
5. Verify the deployed bundle and repository scan contain no credential values.
6. Add/prevent accidental tracking through ignore rules and repository secret scanning approved by the owner.

No production credential rotation, session revocation, remote scan, remote access or history rewrite was performed.
