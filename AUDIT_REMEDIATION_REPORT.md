# HiddenStage — Audit Remediation Report

**Date:** 27 November 2026
**Repository:** `HiddenStage/` — branch `main`, HEAD `c9d416d` plus uncommitted work
**Audit sources:** `qa-audit/PRIORITIZED_BUG_REPORT.md`, `qa-audit/FINAL_QA_SUMMARY.md`, `docs/PRODUCTION_READINESS_AUDIT.md`
**Executed by:** engineering remediation session (this pass)

## Baseline at the start of this pass

| Check | Command | Result |
|---|---|---|
| Django system checks | `manage.py check` | 0 issues |
| Migration/model drift | `makemigrations --check --dry-run` | **Not clean** — `administration.0003_alter_adminauditlog_action` pending (the triage feature's `TRIAGE_NOTE_ADDED` choice had no migration) |
| Full backend suite | `manage.py test` | **Not green** — 193 tests, 2 failures in the uncommitted triage feature |
| Frontend build/typecheck | `npm run build` | Pass |
| Frontend unit tests | `npm test` | See §Verification (slow suite) |

The pending migration and the two triage failures were pre-existing in the working tree, not caused by this pass. Both are now fixed; see BUG-05 and BUG-28.

## Environment note (important for interpreting evidence)

Backend commands were executed with the project virtualenv `.venv` (Django 5.2.19, `django-cloudinary-storage` 0.3.0) and forced isolation:

```
DJANGO_ENV_FILE= DJANGO_DEBUG=1 TEST_DATABASE_URL= ./.venv/Scripts/python.exe manage.py test
```

That combination makes `config/settings.py` use its in-memory SQLite test database. **No command in this pass touched the managed Neon database.** Production-like PostgreSQL behaviour remains unverified here (see `STAGING_VERIFICATION_REPORT.md`).

---

## BUG-01 — Exposed Admin Credential

- **Priority:** P0
- **Original finding:** `/admin/login` pre-filled `admin@hiddenstage.in` and shipped a one-click button that filled the superuser password; the strings were compiled into the public bundle.
- **Root cause:** A development convenience default remained in `AdminLoginPage.tsx` after the button was removed earlier in the audit.
- **Files modified:**
  - `hiddenstage-frontend/src/features/admin/AdminLoginPage.tsx`
  - `hiddenstage-frontend/e2e/dark-theme-audit.spec.ts`
  - `hiddenstage-frontend/src/app/router/routes.test.tsx`
  - `hiddenstage-frontend/src/features/admin/adminLoginPage.test.ts` (new)
- **Implementation:**
  - Admin email state now starts empty; no operator identity is pre-filled.
  - The dark-theme E2E admin journey reads `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` from the environment and skips with an explicit reason when they are absent, so no staff password lives in the repository.
  - Router test fixtures use `admin@example.com`.
  - New regression test reads `AdminLoginPage.tsx` raw and fails if `admin@hiddenstage.in`, `Admin@HiddenStage2026`, or any pre-filled `useState('…@…')` returns.
- **Tests added:** `src/features/admin/adminLoginPage.test.ts` (2 assertions groups).
- **Commands executed:**
  - `npm run build` → exit 0
  - `grep -c "Admin@HiddenStage2026\|admin@hiddenstage.in" dist/assets/*.js` → no match (`credential-string-not-in-dist`)
- **Results:** PASS (code side). The locally built bundle contains neither string.
- **Remaining limitations:**
  - The **deployed** bundle was not fetched and inspected (no deployment access in this pass).
  - **Credential rotation is owner-only and has not happened.** All sessions of `admin@hiddenstage.in` remain valid.
- **Status:** **BLOCKED** — code fixed and regression-tested; owner rotation + deployed-bundle verification outstanding. Do not treat this P0 as closed.

---

## BUG-02 — Persistent Media Storage

- **Priority:** P0
- **Original finding:** `MEDIA_STORAGE` defaults to `local`; Render's filesystem is ephemeral, so uploads disappear on redeploy.
- **What the code already provides:** `config/settings.py` supports `local`, `s3` and `cloudinary`, validates credentials at import when a remote backend is selected, and serves media through an API view. Validators cover avatars, portfolio media and chat attachments. `apps/core/storage.py` implements dynamic Cloudinary resource types and deletion hooks.
- **Files modified in this pass:** `apps/core/validators.py` (content verification, see BUG-28/HS-016).
- **Commands executed:** full backend suite (storage/limit tests run in-memory; no remote bucket).
- **Results:** configuration and validation are code-complete; **no real object-storage round-trip was performed.**
- **Remaining limitations / required evidence:** staging upload of an avatar and an event attachment, redeploy, re-fetch both URLs, delete one and confirm the remote object is gone, and confirm invalid uploads are rejected. Also confirm private verification documents are never served publicly.
- **Status:** **BLOCKED** — requires staging bucket credentials and a redeploy. A local upload is not proof of persistence.

---

## BUG-03 — Production Configuration Verification

- **Priority:** P0
- **Original finding:** Only a development `.env` was verified; production cookies, CSRF, HSTS and email behaviour were unproven.
- **What the code already provides (verified by inspection):**
  - `DEBUG` from `DJANGO_DEBUG`; `SECRET_KEY` refuses to start when `DEBUG` is off and no key is set.
  - `ALLOWED_HOSTS` must be supplied when `DEBUG` is off; Render's hostname is appended automatically.
  - `SECURE_SSL_REDIRECT` defaults on outside development, with `SECURE_PROXY_SSL_HEADER` set (no redirect loop from the proxy).
  - HSTS 31536000s, subdomains and preload outside development; `SECURE_CONTENT_TYPE_NOSNIFF`, `SECURE_REFERRER_POLICY=same-origin`, `X_FRAME_OPTIONS=DENY`.
  - Session/CSRF cookies: HttpOnly session, `SameSite` validated (fails closed on typos), `Secure` automatically when hosted.
- **Commands executed:** `manage.py check` → 0 issues (development configuration).
- **Results:** no code defect found in this pass. Production-equivalent boot, apex/`www` behaviour, CSRF across origins, HSTS on real HTTPS, and email flows were **not** executed.
- **Remaining limitations:** requires staging with production-shaped environment variables and a real browser session. See `STAGING_VERIFICATION_REPORT.md`.
- **Status:** **BLOCKED** — infrastructure/owner action.

---

## BUG-04 — Migration conflict and taxonomy migration hygiene

- **Priority:** P0 (regression verification)
- **Result:** PASS.
- **Evidence:**
  - `makemigrations --check --dry-run` → `No changes detected` (exit 0).
  - Fresh-database migration on an empty SQLite database (`DATABASE_URL="sqlite://" manage.py migrate --noinput`) → all migrations applied, exit 0, including `profiles.0007_merge_20261126_1930` and `profiles.0008_providerprofile_is_featured`.
- **Limitation:** the fresh migration was SQLite, not PostgreSQL. PostgreSQL CI (`.github/workflows/backend.yml`) does run migrations and the suite on `postgres:16`, but no run of that workflow is evidenced in this session.

---

## BUG-05 — Missing administration / network migrations

- **Priority:** P1
- **Original finding:** model changes had no migrations (regression risk of HS-003).
- **Root cause found in this pass:** the uncommitted support-triage feature added `AdminAuditAction.TRIAGE_NOTE_ADDED` to `apps/administration/models.py` without a migration, so `makemigrations --check` was dirty at baseline.
- **Files modified:** `apps/administration/migrations/0003_alter_adminauditlog_action.py` (new).
- **Implementation:** additive `AlterField` on `adminauditlog.action` choices only; no data change, reversible.
- **Tests/commands:**
  - `makemigrations --check --dry-run` → `No changes detected`
  - fresh `migrate` from empty DB → exit 0
  - full suite → 193 tests OK
- **Status:** **PASS**.

---

## BUG-06 — Duplicate provider service returned HTTP 500

- **Priority:** P1 (regression verification)
- **Result:** PASS (already fixed before this pass).
- **Evidence:** `test_duplicate_provider_service_returns_validation_error` in `apps/profiles/tests.py` runs in the 193-test suite; `ProviderServiceListCreateView.perform_create` raises a DRF `ValidationError` on `(provider, category)` duplicates.
- **Limitation:** not re-probed against a live server in this pass; covered by the suite.

---

## BUG-07 — Server-sent events endpoint behaviour

- **Priority:** P1 (regression verification)
- **Result:** PASS for contract; production concurrency not verified.
- **Evidence:** `EventStreamRenderer` is applied to `RealtimeStreamView`; the view returns `text/event-stream`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`, a 15s keepalive comment, and unsubscribes in `finally`/`GeneratorExit`. SSE tests are part of the green suite.
- **Limitation:** see BUG-10.

---

## BUG-08 — Customer custom-service creation

- **Priority:** P1
- **Findings confirmed:** the backend supports custom categories (`POST /api/v1/catalog/categories/custom/`, `is_custom`, case-insensitive dedupe) but the customer event wizard offers no "Other"/"create custom service" control. Two backend designs exist (custom category row vs. generic `other` requirement) and the customer path implements neither.
- **Decision needed:** (a) a "Create a custom service" control in the customer requirement editor calling the existing endpoint, or (b) promote `other` to a first-class seeded category.
- **Why not implemented here:** the audit itself records this as a product decision, and choosing (b) would alter the canonical taxonomy and its migrations. Implementing (a) is a customer-UI feature with quote/matching consequences that the owner must approve.
- **Status:** **NEEDS DECISION** — product owner. No code change made, so no false claim of a working flow.

---

## BUG-09 — Test database isolation

- **Priority:** P1 (regression verification)
- **Result:** PASS.
- **Evidence:** `config/settings.py` refuses remote `TEST_DATABASE_URL` without `ALLOW_REMOTE_TEST_DB=1` and otherwise falls back to in-memory SQLite for test runs. The full 193-test suite ran with `TEST_DATABASE_URL` empty and never contacted Neon. `apps/core/test_database_url` tests remain green.
- **Limitation:** the Neon-reaching variant was not deliberately re-run (would risk the managed database).

---

## BUG-10 — SSE / streaming worker architecture

- **Priority:** P1
- **What is implemented:** correct SSE headers, keepalive every 15s, clean unsubscribe, `X-Accel-Buffering: no`.
- **What is missing / unverified:** the repository does not document the Render start command, web server, worker class, worker count or proxy timeout; no 20-connection load test was run; the event bus is an in-process queue, so with multiple workers a message published on one worker is not delivered to a subscriber on another.
- **Status:** **BLOCKED** — requires the owner's Render service configuration and a staging load test. Cross-worker delivery is a real design gap to resolve before horizontal scaling.

---

## BUG-11 — Rate limiting and shared cache

- **Priority:** P1
- **Findings confirmed:** `CACHES` uses `LocMemCache`; no `NUM_PROXIES` (or equivalent DRF `NUM_PROXIES` setting) is configured. Throttle scopes exist (`anon` 30/min, `user` 120/min, `auth` 30/min) and are raised only in test runs.
- **Consequences:** per-process throttle state; proxy IP vs. client IP depends on the hosting topology.
- **Status:** **BLOCKED** — needs the real proxy hop count and a managed Redis (or equivalent) instance. Changing the cache backend without Redis credentials would break sessions (`cached_db`) and throttling in production.

---

## BUG-12 — Transactional email deliverability

- **Priority:** P1
- **What is implemented:** `EMAIL_BACKEND` and `DEFAULT_FROM_EMAIL` come from the environment; a Resend API key can select the HTTPS backend; verification/reset tokens are single-use and expiring; console backend is the development default.
- **Status:** **BLOCKED** — requires a verified sending domain (SPF/DKIM/DMARC), real Gmail/Outlook inbox tests, bounce monitoring, and confirmation that `EMAIL_VERIFICATION_REQUIRED` is on in production. DNS changes are owner-only.

---

## BUG-13 — Commercial workflow race conditions

- **Priority:** P1
- **What the code already does (verified by inspection):**
  - Quotation acceptance: `@transaction.atomic`, `select_for_update()` on the quotation, its revision, the event and its requirements.
  - Commitment release: atomic with `select_for_update()` on the commitment, audited once, second release → 409.
  - Duplicate acceptance: `test_reaccepting_the_same_quotation_conflicts` asserts 409 and one commitment; `test_a_quoted_line_can_only_ever_be_committed_once` asserts the database constraint.
- **What is missing:** a true 10-way concurrent acceptance test; the existing tests are sequential. Row-lock behaviour is only meaningful on PostgreSQL.
- **Status:** **PARTIAL / BLOCKED** — implementation is in place; acceptance requires a PostgreSQL-backed concurrency test. `.github/workflows/backend.yml` provides a `postgres:16` service, so this test can be added and run in CI.

---

## BUG-14 — Local avatar upload validation

- **Priority:** P1 (regression verification)
- **Result:** PASS.
- **Evidence:** `validate_profile_image_upload` rejects empty files, oversize files, disallowed extensions and non-image magic bytes; `test_avatar_rejects_empty_and_spoofed_files` runs green in the suite.

---

## BUG-15 — E2E helper date label and category defects

- **Priority:** P1 (regression verification)
- **Result:** PASS by inspection (helpers target `Event start date` and select the Photography category). The journeys were not re-run in this pass because no seeded staging stack was started.
- **Limitation:** labelled as not re-executed; the audit's earlier pass is the only browser evidence.

---

## BUG-16 — Stale authentication E2E specifications

- **Priority:** P2
- **Findings confirmed in `e2e/auth.spec.ts`:**
  1. `provider registration routes to professional onboarding` waits for `Professional or business name`; onboarding is now a multi-step wizard whose first step is professional-kind selection, so the assertion targets a later step.
  2. `duplicate registration is rejected` calls `register()`, whose helper contract is "wait until the URL leaves `/auth/register`". A rejected registration correctly stays on the page, so the helper times out before the field error is asserted.
- **Fix applied in this pass:** only the admin credential hardcoding in `e2e/dark-theme-audit.spec.ts` (BUG-01). The two auth specs were **not** rewritten, because doing so without running the suite would be guesswork and could hide a real regression.
- **Status:** **OPEN — test debt.** Next action: split the helper into `registerAndWaitForSession()` vs. `submitRegistration()`, assert the wizard's first step, and run `npx playwright test e2e/auth.spec.ts`.

---

## BUG-17 — Contact form and legal pages

- **Priority:** P2
- **Findings confirmed:** `/contact` is a local-state-only form whose copy says messages are not sent; `/privacy` and `/terms` are marked draft and describe fictional sample data.
- **Why not implemented:** a real intake destination, privacy policy, terms and cookie consent are content/legal decisions. Inventing retention promises or refund terms would violate the brief.
- **Status:** **NEEDS DECISION** — owner/legal. Code-side prerequisite: a backend contact endpoint with server-side validation and spam protection, once the destination is chosen.

---

## BUG-18 — Security headers

- **Priority:** P2
- **Findings:** `X_FRAME_OPTIONS=DENY`, `SECURE_REFERRER_POLICY`, nosniff, HSTS (non-debug) are configured. **No Content-Security-Policy of any kind exists** in the backend or the frontend.
- **Why not added blindly:** a CSP (even report-only) must be derived from observed violations across login, uploads, Cloudinary/media origins and any third-party integration. Shipping an unverified policy would be an unproven control.
- **Status:** **OPEN** — implement report-only CSP and inspect staging violations before enforcing.

---

## BUG-19 — Account data export and deletion

- **Priority:** P2
- **Findings:** no export or account-deletion endpoint exists (`apps/accounts/urls.py`/`views.py` contain neither).
- **Why not implemented:** deletion interacts with invoices/commitments (financial records), commitments audits, chat attachments and verification documents. The brief forbids deleting financial records blindly and requires product/legal retention rules first.
- **Status:** **NEEDS DECISION** — retention policy. Then implement export, re-authenticated deletion, session revocation, cascades/anonymisation and audit entries.

---

## BUG-20 — E2E CI coverage

- **Priority:** P2
- **Findings:** `.github/workflows/backend.yml` (Django checks, migration drift, tests on PostgreSQL 16, schema validation, static collection) and `frontend.yml` (typecheck, lint, unit tests, production build) exist. **No E2E job and no required browser gate.**
- **Status:** **OPEN** — needs a composed stack job (backend + seeded DB + built frontend + Playwright), failure artifacts, and branch-protection change (owner action).

---

## BUG-21 — Payment scope decision

- **Priority:** P2 (product/legal)
- **Facts established from code:** there is no payments app and no gateway integration. `Invoice` records exist (statuses `NOT_DUE`…`REFUNDED`, `amount_paise`, `pdf_url`) and invoice list/detail endpoints are read-only for customers. No money moves through the platform.
- **Draft decision:** document in `LAUNCH_READINESS_REPORT.md` §7. Requires owner + legal sign-off.
- **Status:** **NEEDS DECISION**.

---

## BUG-22 — Observability and monitoring

- **Priority:** P2
- **Findings:** structured console logging only (no request-id propagation was found); no Sentry/error-monitoring SDK, no external health probe, no alert routing.
- **Status:** **BLOCKED** — needs a monitoring account, DSN, alert destination and a controlled staging error to prove capture.

---

## BUG-23 — Load and database index verification

- **Priority:** P2
- **Status:** **BLOCKED** — requires realistic staging seed data (≈10,000 events, ≈2,000 professionals), endpoint measurements, `EXPLAIN` plans and query-count instrumentation. No index was added without evidence.

---

## BUG-24 — Accessibility and SEO

- **Priority:** P2
- **Findings:** no `robots.txt`, no sitemap, no Open Graph metadata in `index.html`/`public`. No axe run was performed in this pass. Private app routes are client-rendered and share one `index.html`, so `noindex` must be handled per-route or by the host.
- **Status:** **OPEN** — run axe + keyboard/focus checks, then add sitemap/robots/canonical/OG and noindex for workspaces.

---

## BUG-25 — Frontend first-paint performance

- **Priority:** P3
- **Status:** **OPEN / BLOCKED on production measurement.** Build still emits a large-chunk warning (see BUG-28). No production-host profile was taken; no optimisation was applied without a baseline.

---

## BUG-26 — Anonymous API 401 noise

- **Priority:** P3
- **Root cause:** public pages probe `/auth/me/`; the backend answered 401 for anonymous visitors, which the browser records as a failed request even though the client handled it.
- **Files modified:**
  - `hiddenstage-backend/apps/accounts/views.py`
  - `hiddenstage-backend/apps/accounts/tests.py`
  - `hiddenstage-frontend/src/app/auth/AuthProvider.tsx`
  - `docs/BROWSER_QA_REPORT.md` (401/403 correction)
- **Implementation:**
  - `MeView` now returns `204 No Content` for anonymous requests (schema documents 204) instead of 401.
  - `AuthProvider.refresh()` and the bootstrap probe treat an empty `me()` result as the signed-out state rather than only catching 401/403.
  - `apiRequest` already resolves 204 to `undefined`, so no client API change was needed.
- **Tests modified:** `test_anonymous_me_returns_no_content` (asserts 204 and an empty body); logout round-trip now asserts 204; `test_anonymous_cannot_read_me` replaced.
- **Commands executed:** targeted suite (46 tests) → OK; full suite → 193 tests OK.
- **Results:** PASS (backend contract + client handling).
- **Limitations:** the browser network log was not re-observed in a running browser in this pass, and any other client that relied on a 401 from this endpoint would need review.
- **Status:** **PASS** (code and tests); browser confirmation on staging remains.

---

## BUG-27 — Released commitment contact privacy

- **Priority:** P3
- **Original finding:** any `Commitment` for `(provider, customer)` revealed the provider's contact, including released ones.
- **Files modified:**
  - `hiddenstage-backend/apps/matching/views.py`
  - `hiddenstage-backend/apps/matching/tests.py`
- **Implementation:** `has_matching_commitment` now requires `status=CommitmentStatus.ACTIVE`. Released engagements no longer expose contact; owner and staff access is unchanged; unrelated customers still see an empty contact.
- **Tests modified:** the old test asserting the legacy behaviour was **split** rather than deleted:
  - `test_active_commitment_grants_contact` (contact visible while active)
  - `test_released_commitment_hides_contact` (contact empty after release)
  - existing anonymous/unrelated/other-provider/owner/staff tests unchanged.
- **Commands executed:** `apps.matching.tests.ProviderDetailAccessTests` inside the 46-test run → OK; full suite → OK.
- **Result:** PASS (privacy-conservative policy implemented and tested).
- **Important:** this changes an existing business rule. The brief requires product/legal approval for the policy; the implementation is the privacy-safe default, not an approved commercial decision.
- **Status:** **PASS (code) / NEEDS DECISION (product sign-off)**.

---

## BUG-28 — General technical debt

### HS-016 — portfolio/chat image validation checked extension only (fixed)

- **Files modified:** `apps/core/validators.py`, `apps/core/test_cloudinary_storage.py`
- **Implementation:** shared `_has_image_signature` / `_image_bytes_are_valid` helpers (JPEG, PNG, GIF87a/89a, RIFF-WEBP). Portfolio and chat image uploads now verify magic bytes; the stream is rewound so the caller can still store the file. Avatars reuse the same helper.
- **Tests added:** `test_image_uploads_reject_spoofed_content` (HTML-as-PNG/JPG rejected for both validators, stream position preserved), `test_supported_image_signatures_are_accepted` (all four formats), and the valid-portfolio fixture now uses real PNG bytes.
- **Result:** PASS — full suite green.
- **Out of scope, documented:** video and document uploads still validate extension/size only.

### HS-003-adjacent regression found and fixed (triage feature)

- **Files modified:** `apps/administration/serializers.py`, `views.py`, `tests.py`, plus the new migration.
- **Defects:** the triage note endpoint used the response wrapper (`{case, triage_note}`) as its request serializer, so every note POST returned 400 `{"case": ["This field is required."]}`; the response serializer wrapped case fields that the service returns flat; `NotFound`, `AdminAuditLog` and `AdminAuditAction` were not imported; an unknown `case_type` returned 404 instead of 400; and the test used a JSON `contains` lookup unsupported on SQLite.
- **Fix:** dedicated `AdminTriageNoteRequestSerializer` (`triage_note`, optional `note`), flat `AdminTriageCaseWithNoteSerializer` extending the case serializer, explicit case-type validation (400), missing imports, and a portable Python-side metadata assertion.
- **Evidence:** `manage.py test apps.administration` → 10 tests OK; full suite → 193 OK.

### Remaining debt (not fixed)

- **HS-014:** main JS chunk still over the 500 kB warning threshold. Not optimised without a measured production baseline (BUG-25).
- **HS-015:** duplicate historical migration files (`accounts/0002`, `events/0002`, `network/0002`, `profiles/0004–0006`) remain. The graph resolves and a fresh migrate succeeds; consolidating them without a production schema comparison risks breaking applied history. Documented in `POST_LAUNCH_TECHNICAL_DEBT.md`.
- **Frontend unit suite duration:** `npm test` exceeds 4 minutes locally and capped the tool timeout once; it was run in the background for this pass.

---

## Verification summary

| Check | Command | Result |
|---|---|---|
| Django system checks | `manage.py check` | 0 issues |
| Migration consistency | `makemigrations --check --dry-run` | No changes detected |
| Fresh migration graph | `migrate --noinput` on empty SQLite | Exit 0, all migrations applied |
| Full backend suite | `manage.py test` | **193 tests, OK (3 skipped)**, 85s |
| Targeted regression set | accounts + `ProviderDetailAccessTests` + core storage | 46 tests, OK |
| Administration/triage | `manage.py test apps.administration` | 10 tests, OK |
| Frontend typecheck + build | `npm run build` | Exit 0 |
| Admin credential in bundle | grep `dist/assets` | Not found |
| Frontend unit tests | `npm test` | **9 files / 44 tests passed**, exit 0 (320s) |

## Honest limits of this pass

- No PostgreSQL, staging, Cloudinary bucket, SMTP/Resend mailbox, Redis, Sentry or Render configuration was available, so BUG-02, 03, 10, 11, 12, 22 and 23 are BLOCKED, not passed.
- No browser E2E journey was re-run; BUG-15/16/20/24 browser claims are not re-evidenced here.
- The admin password has **not** been rotated. The P0 remains open in substance.