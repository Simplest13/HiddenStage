# HiddenStage — Launch Readiness Report

**Date:** 27 November 2026
**Remediation pass:** audit fixes on top of `main` (`c9d416d`) plus the uncommitted support-triage work
**Companion documents:** `AUDIT_REMEDIATION_REPORT.md`, `BUG_FIX_TRACKER.md`, `STAGING_VERIFICATION_REPORT.md`, `POST_LAUNCH_TECHNICAL_DEBT.md`

---

## 1. Executive summary

This pass fixed every issue that could be fixed from the repository with proof, and deliberately did **not** claim any issue that depends on production infrastructure, owner credentials or product/legal decisions.

Batch 11 additionally corrected cached expired-session acceptance and an administration customer-list N+1 query. These local corrections do not change the production verdict: credential rotation/session revocation, sensitive-artifact remediation, production configuration, PostgreSQL/Redis, live browser and mobile verification remain outstanding.

What is now true and evidenced:

- The backend suite is green: **193 tests, OK (3 skipped)** on an isolated in-memory SQLite database.
- The migration graph is consistent (`makemigrations --check` → *No changes detected*) and applies cleanly to an empty database, including the previously missing triage audit-log migration.
- The frontend typechecks and builds; the production bundle contains **neither the exposed admin email nor the exposed password**.
- Anonymous visitors now receive **204** from `/auth/me/` instead of a 401, and the client treats that as the signed-out state.
- Provider contact details are revealed **only for an ACTIVE commitment**; released engagements no longer expose them.
- Portfolio and chat **image uploads now verify magic bytes**, not just the file extension.
- Four real defects in the uncommitted support-triage feature were fixed (request/response serializer misuse, missing imports, wrong 404-for-unknown-type, and a SQLite-incompatible test assertion).

What is **not** true, and must not be reported as done:

- The compromised admin password has **not been rotated**. This alone blocks a public launch.
- Persistent media storage has **not** been proven with a real upload/redeploy/delete round-trip.
- Production configuration has **not** been booted or exercised in a production-shaped environment.
- PostgreSQL concurrency, email deliverability, shared-cache throttling, SSE concurrency, monitoring, load and SEO/a11y remain unverified.
- The customer custom-service journey, contact form/legal copy, account deletion policy and payment model are product/legal decisions that engineering must not invent.

## 2. Bugs fixed in this pass

| BUG | Fix | Proof |
|---|---|---|
| BUG-01 (code side) | Admin login no longer pre-fills an identity; E2E admin credentials come from env with an explicit skip; regression test forbids the strings | `npm run build` exit 0; `dist` grep clean; new test |
| BUG-05 | Added `administration.0003_alter_adminauditlog_action.py` | drift check clean; fresh migrate exit 0 |
| BUG-26 | `/auth/me/` → 204 for anonymous; client tolerates empty probe | 46-test targeted run; full suite green |
| BUG-27 | Contact visibility limited to ACTIVE commitments | `ProviderDetailAccessTests` green (split regression tests) |
| BUG-28 (HS-016) | Image magic-byte checks for portfolio and chat uploads | new spoofed-image + signature tests green |
| BUG-28 (triage) | Note endpoint serializer/import/status fixes | `apps.administration` 10 tests green; suite green |

## 3. Already resolved, re-verified as regressions

| BUG | Check performed this pass |
|---|---|
| BUG-04 (HS-002) | `makemigrations --check` + fresh empty-DB migrate |
| BUG-06 (HS-004) | Duplicate provider-service regression test in the green suite |
| BUG-07 (HS-005) | SSE renderer/headers/keepalive + SSE tests in the green suite |
| BUG-09 (HS-006) | Suite executed with `TEST_DATABASE_URL` empty; isolation logic inspected |
| BUG-14 (HS-008) | Avatar validation tests in the green suite |
| BUG-15 (HS-009) | Helpers inspected; journeys not re-run |

## 4. Still open

- **P0:** BUG-01 rotation and deployed-bundle proof; BUG-02 storage round-trip; BUG-03 production configuration.
- **P1:** BUG-08 (product decision); BUG-10 (worker topology/load); BUG-11 (Redis/proxy); BUG-12 (email domain); BUG-13 (PostgreSQL concurrency test).
- **P2:** BUG-16 (stale auth E2E), BUG-17 (contact/legal), BUG-18 (CSP), BUG-19 (export/deletion), BUG-20 (E2E CI), BUG-21 (payment decision), BUG-22 (monitoring), BUG-23 (load/indexes), BUG-24 (a11y/SEO).
- **P3:** BUG-25 (production perf), BUG-28 residual (chunk size, duplicate historical migrations, video/document content validation).

## 5. Owner-only actions

1. **Rotate the `admin@hiddenstage.in` password now**, revoke its sessions, confirm the old password fails, and consider dropping superuser status if a staff account is sufficient.
2. Verify the **deployed** frontend bundle no longer contains the old email/password.
3. Approve the privacy policy, terms of service, cookie notice and contact destination.
4. Decide the custom-service design, the contact-retention policy, and the payment/collection model.
5. Own the DNS changes for transactional email (SPF/DKIM/DMARC) and the monitoring account/alert route.
6. Authorise any production migration or deployment step. This pass applied no production migration and no deployment.

## 6. Infrastructure-dependent actions

See `STAGING_VERIFICATION_REPORT.md`. In short: a production-shaped staging environment with PostgreSQL, a Cloudinary/S3 bucket, Redis, a real mailbox and Render service visibility is required before BUG-02/03/10/11/12/22/23 can move.

## 7. Product / legal decisions

### 7.1 Payment scope (BUG-21) — draft for owner and legal review

Facts established from the code, not assumptions:

- There is **no payments app and no gateway integration**. No card, UPI or wallet credential is handled.
- `Invoice` records exist in `apps/commitments` (statuses from `NOT_DUE` to `REFUNDED`, amounts in integer paise, optional `pdf_url`). Customers can **list and read** invoices only.
- Quotations carry integer-paise amounts; commitments record accepted lines. No settlement, payout or escrow code exists.

Decision questions and engineering's recommendation:

1. **Does money move through HiddenStage at launch?** Recommended: **no**. The platform records agreed amounts and invoices; it does not collect or hold funds.
2. **Do customers pay providers directly?** Recommended: **yes**, off-platform, using the agreed invoice as the commercial record.
3. **Do Managers collect from customers?** Recommended: not through the platform at launch; any manager collection is a private commercial arrangement.
4. **Subscription, lead fee or transaction fee?** Recommended: **none at launch**. Introducing a fee requires pricing, tax and payment-provider work.
5. **Licensed payment partner required?** Yes, if any of 1–4 changes to on-platform collection or payouts. That requires qualified legal and provider advice.
6. **Refunds, disputes, cancellations, chargebacks.** At launch these are governed by the terms of service and the provider/customer agreement. No platform-initiated refund should be promised in product copy.
7. **Who issues invoices?** The provider issues its own invoice; HiddenStage's `Invoice` record mirrors the agreed amount and is not a tax invoice unless legal review says otherwise.
8. **Public claims.** Do not claim escrow, buyer protection, guaranteed refunds or "secure payments" until a licensed flow exists.

**Status:** NEEDS DECISION. No payment code was added; nothing was simulated as a real payment.

### 7.2 Other decisions

- **BUG-08 custom service:** (a) customer-side "create custom service" calling the existing custom-category endpoint, or (b) a seeded first-class `other` category. (a) preserves taxonomy and existing parity tests.
- **BUG-17 contact/legal:** requires approved copy and a real intake destination (mailbox, ticketing or backend endpoint).
- **BUG-19 export/deletion:** retention rules for invoices, commitments, audits, chat attachments and verification documents must be approved before deletion ships.
- **BUG-27 contact privacy:** the implemented policy is the privacy-conservative default (active engagements only). Confirm or amend in writing.

## 8. Test results (actually executed)

| Check | Command | Result |
|---|---|---|
| Django checks | `manage.py check` | 0 issues |
| Migration drift | `makemigrations --check --dry-run` | No changes detected |
| Fresh schema | `migrate --noinput` on empty SQLite | Exit 0 |
| Backend suite | `manage.py test` | **193 tests, OK (3 skipped)**, 85s |
| Targeted regressions | accounts + provider detail + storage validators | 46 tests, OK |
| Triage/admin | `manage.py test apps.administration` | 10 tests, OK |
| Frontend build | `npm run build` (typecheck + vite build) | Exit 0 |
| Bundle credential scan | grep `dist/assets/*.js` | No match |
| Frontend unit tests | `npm test` | **9 files / 44 tests passed**, exit 0 (320s) |

**Not executed:** PostgreSQL suite, Playwright journeys, axe, load tests, storage round-trip, email delivery, production config smoke. These are not passes.

## 9. Files changed

Backend:
- `apps/accounts/views.py`, `apps/accounts/tests.py`
- `apps/matching/views.py`, `apps/matching/tests.py`
- `apps/core/validators.py`, `apps/core/test_cloudinary_storage.py`
- `apps/administration/serializers.py`, `apps/administration/views.py`, `apps/administration/tests.py`
- `apps/administration/migrations/0003_alter_adminauditlog_action.py` (new)

Frontend:
- `src/features/admin/AdminLoginPage.tsx`
- `src/app/auth/AuthProvider.tsx`
- `src/app/router/routes.test.tsx`
- `e2e/dark-theme-audit.spec.ts`
- `src/features/admin/adminLoginPage.test.ts` (new)

Docs:
- `docs/BROWSER_QA_REPORT.md`
- this report set

## 10. Migration changes

- **Added:** `administration/0003_alter_adminauditlog_action` — choices-only `AlterField`, additive and reversible, no data migration.
- **No** production migration was applied.
- No historical migration file was deleted or squashed.

## 11. Deployment changes

None. No deploy, DNS, credential rotation, infrastructure setting or payment configuration was changed.

## 12. Final launch verdict

# NOT READY — OWNER / INFRASTRUCTURE ACTIONS PENDING

Rationale: the P0 credential is still live, and media persistence plus production configuration are unproven. The code-side defects found in this pass are fixed and tested, but a green local suite is not evidence of production readiness. Product/legal decisions (custom service, contact/legal copy, data retention, payments) are also outstanding and are listed above.

Minimum conditions to reach **READY FOR CONTROLLED PILOT**:

1. Admin password rotated, sessions revoked, deployed bundle verified clean.
2. Staging with production-shaped settings: uploads persist across redeploy, cookies/CSRF/HTTPS verified, email delivered, shared cache and proxy trust configured.
3. A fresh PostgreSQL migration and the backend suite on PostgreSQL, including a 10-way concurrent acceptance test.
4. Approved custom-service design implemented and tested through matching/quotation.
5. Contact form with a real destination, approved privacy/terms/cookie copy.
6. Monitoring and an external health probe live, with one controlled staging error proven captured.
7. SSE concurrency and normal API latency proven at the target worker configuration.
8. Owner sign-off on the contact-privacy policy and the payment scope decision.
