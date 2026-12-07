# Batch 05A.2 Targeted Validation Report

**Date:** 2026-12-06  
**Scope:** local infrastructure recovery, browser integration, migration coverage, contact-sharing validation, and Capacitor inspection.

## Verdict

**B — Conditionally validated.** The secure customer-manager lifecycle is validated against isolated SQLite and real browser journeys for discovery, request, manager acceptance, withdrawal, expiry, and disconnect. Public release remains disabled by default. PostgreSQL authentication and an independent browser-account context remain unresolved, so this is not a production-readiness or full cross-account browser sign-off.

## Infrastructure

- Local PostgreSQL service is running and `pg_isready` reports accepting connections.
- Safe authentication attempt for the configured `hiddenstage` role failed with password authentication failure. No password guessing, `pg_hba.conf` weakening, credential reset, database modification, or remote Neon access was performed.
- Local browser validation used an isolated SQLite database at `C:/Users/Admin/AppData/Local/Temp/hiddenstage-batch05a2-browser.sqlite3`.
- The secure feature can be enabled only for local integration when both `HIDDENSTAGE_LOCAL_RUNTIME=1` and `HIDDENSTAGE_LOCAL_SECURE_CONNECTIONS=1` are set. The default/public flag remains false.

## Browser journeys

| Journey | Result | Evidence |
|---|---|---|
| A — customer discovery/request | PASS | Public agency profile exposed Connect only after login; valid corporate note sent; request was PENDING with one transition and one manager notification; no conversation was created. |
| B — manager review/acceptance | PASS | Manager workspace showed request, note, and Accept/Decline only; acceptance produced ACCEPTED; customer view exposed Disconnect/Block only. |
| C — withdrawal/expiry | PASS | Withdrawal produced WITHDRAWN; an expired pending request was lazily materialized as EXPIRED with no withdrawal action. |
| D — disconnect/history | PASS | Accepted relationship transitioned to DISCONNECTED while the relationship identity/history remained available. |
| E — block/unblock | NOT BROWSER-COMPLETE | Service and API coverage exist; the shared browser session could not safely provide a second independent authenticated context for a clean terminal restriction run. |
| F — cross-account isolation | NOT BROWSER-COMPLETE | Backend isolation coverage remains available; integrated browser tabs shared cookies, preventing a reliable independent third-party browser proof. |

No messaging, quotation, realtime, production, public activation, or remote infrastructure was enabled.

## Validation changes

- Added shared introductory-context validation rejecting obvious emails, URLs, phone numbers, WhatsApp/Telegram references, and social handles without echoing sensitive input.
- Extended migration validation with customer/provider/event/invitation fixtures and preserved historical conversation/message rows.
- Fixed secure-page loading fallback so it cannot reveal the legacy messaging UI while secure data is loading.
- Fixed secure connection-list integration to call the secure request endpoint, allowing lazy expiry to execute and preventing stale PENDING actions.

## Capacitor

`npx cap ls` succeeded with `NODE_OPTIONS=--experimental-strip-types`; Capacitor CLI 8.6.3 detected `@capacitor/app@8.1.2` for Android and iOS. Native builds and device checks were not run.

## Final regression

- Backend: **296 tests, OK; 3 skipped**; Django check clean; migration check clean.
- Frontend: typecheck passed; **13 files and 63 tests passed**; lint passed with existing warnings; production build passed.

## Owner follow-up

1. Provide/repair the authorized local PostgreSQL test role/database through the normal owner-managed credential path; do not weaken authentication policy.
2. Re-run E and F with separate browser profiles/contexts.
3. Repeat the full regression after any documentation or code correction.
