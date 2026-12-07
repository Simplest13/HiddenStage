# Batch 03.3 — Final Onboarding Integration and Closure Report

Date: 2026-12-06  
Scope: final onboarding integration, authorization/eligibility audit, migration-history validation, frontend closure checks.

## A. Executive summary

Batch 03.3 is **conditionally closed** for the controlled local runtime and is ready for Batch 04 after the documented PostgreSQL verification blocker is cleared.

The real browser journey passed on standard ports (`127.0.0.1:5173` frontend and `127.0.0.1:8000` backend) against a fresh isolated SQLite database. The runtime failure was traced to stale Django processes serving the old lock query, and the local `.env` selecting `.env.neon` unless `DJANGO_ENV_FILE` is explicitly cleared. No production/Neon write was performed.

## B. Runtime and browser-journey evidence

| Check | Result | Evidence |
| --- | --- | --- |
| Standard frontend/backend ports | PASS | Vite on `127.0.0.1:5173`; Django on `127.0.0.1:8000`. |
| Isolated database | PASS | `DJANGO_ENV_FILE=''` and `DATABASE_URL=sqlite:///C:/Users/Admin/AppData/Local/Temp/hiddenstage-batch033-runtime.sqlite3`; migrations applied to the fresh file. |
| Registration | PASS | Real browser registration created `batch0332@example.test` and navigated to customer onboarding. |
| Email verification behavior | OBSERVED | Development registration permitted the route without a verification gate; no fabricated verification email was claimed. Backend tests cover the verification-required path. |
| Company save | PASS | `Acme Technologies` and `TECHNOLOGY` persisted through the real API. |
| Representative save | PASS | `People Operations Lead` / `Human Resources` persisted through the real API. |
| Location save | PASS | `560001`, `MG Road`, `Bengaluru`, `Karnataka` persisted through the real API. |
| Review and completion | PASS | Browser completed the profile and navigated to `/app`. |
| Refresh persistence | PASS | Reloaded `/app`; customer workspace and identity remained available. |
| Sign-out/sign-in | PASS | Browser sign-out returned to login; sign-in returned to the customer workspace. |
| Save/resume | PASS | Reloading onboarding after partial company/representative saves restored the saved fields and advanced from the persisted state. |
| CSRF/CORS | PASS on controlled runtime | Standard `127.0.0.1:5173` origin was accepted by the isolated backend. No wildcard or bypass was added. |

The original PostgreSQL error was `FOR UPDATE cannot be applied to the nullable side of an outer join`. The lock query now locks the `CustomerProfile` row without `select_related("business")`, then reloads relations after the transaction.

## C. Authorization and eligibility audit

- Customer organization creation is server-owned. Client-supplied organization IDs and unsupported representative/permission fields are rejected.
- A customer cannot attach an existing organization or convert an agency organization into a customer organization.
- The customer onboarding path creates exactly one active `PRIMARY` representative for the authenticated user with empty scopes; representative privileges are not client-controlled.
- The corporate identity settings card allows only the current customer to edit its organization name, industry, designation, and department. Mobile-number completion remains available in Account Settings.
- Historical location-only customer profiles remain readable and are not retroactively reclassified.
- New event creation and event submission now call the centralized `customer_commercial_eligibility_error()` release policy. They require verified email and a complete corporate profile. Historical reads and existing records remain accessible.
- Provider/agency identity remains separate from customer organization identity; manager business creation remains classified as `EVENT_AGENCY`.

## D. Migration-history validation

- No new migration was created in Batch 03.3. Existing corporate identity migration remains `profiles.0011_corporate_identity`.
- `python manage.py makemigrations --check --dry-run`: PASS — no changes detected.
- Synthetic migration replay with `MigrationExecutor`: PASS. A location-only customer was created against the pre-0011 historical state, migrated through `profiles.0011_corporate_identity`, and verified after migration with its location preserved.
- SQLite migration smoke test: PASS.
- PostgreSQL validation: BLOCKED. Docker is installed but the Docker Desktop Linux engine is unavailable. The configured `.env.neon` points to a remote Neon database and was not used because production/remote access is out of scope. PostgreSQL-specific release validation remains required before production release.

## E. Frontend and accessibility checks

- Added dedicated `OnboardingPage.test.tsx` coverage for step-specific payload persistence and the representative-to-location transition.
- Added minimal corporate identity management to Account Settings, alongside the existing mobile-number and default-location controls.
- Frontend typecheck: PASS.
- Frontend lint: PASS with existing repository warnings.
- Frontend production build: PASS with the existing large-main-chunk warning.
- Existing frontend Vitest suite rerun with one thread: **12 files, 61 tests passed**. The dedicated onboarding test also passed independently: **1 file, 1 test**. The initial default worker run reached 11 files / 48 tests before a Vitest fork-worker startup timeout; the constrained rerun completed successfully.
- Browser settings surface was inspected at 320, 390, 768, 1024, and 1440 viewport widths. No horizontal overflow was observed in the inspected surface, and accessible labels/roles were present for the identity and location controls.

## F. Regression and final checks

- Backend focused regression: PASS — 16 tests across events and corporate identity.
- Backend full suite: **279 tests, 276 passed, 3 skipped, 0 failures/errors**; Django system check clean.
- `python manage.py check`: PASS.
- `python manage.py makemigrations --check --dry-run`: PASS.
- Frontend typecheck: PASS.
- Frontend lint: PASS with existing warnings.
- Frontend build: PASS.
- `git diff --check`: PASS; only line-ending normalization warnings were reported.

## G. Remaining debt and release blockers

1. Run the migration and browser/API regression suite against an authorized local PostgreSQL instance. Do not use `.env.neon` or any production/remote Neon database for this validation.
2. Confirm the intended development email-verification mechanism in the final local deployment. The browser flow observed direct onboarding access in this environment; production verification must remain enforced according to deployment configuration.
3. Review the existing frontend lint warnings and large bundle warning as separate hardening work; they do not block this batch’s functional closure.

## H. Final verdict

**ONBOARDING CONDITIONALLY CLOSED — READY FOR BATCH 04 WITH DOCUMENTED RELEASE BLOCKERS.**

The onboarding contract, persistence behavior, authorization boundaries, centralized commercial eligibility gate, migration replay, account-settings editing, responsive inspection, and regression checks are complete for the isolated local runtime. PostgreSQL verification and deployment-specific email verification remain explicit release conditions.
