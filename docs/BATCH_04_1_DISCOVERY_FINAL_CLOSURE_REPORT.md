# Batch 04.1 — Customer Discovery Integration, Privacy and Final Closure Report

**Date:** 2026-12-06  
**Scope:** Batch 04.1 only  
**Runtime policy:** Local SQLite runtime only; no production or remote Neon database was accessed.

## A. Executive summary

Batch 04.1 closes the customer dashboard and agency-discovery hardening work for local development. The implementation now has a fail-closed local database wrapper, explicit agency eligibility, historical `UNCLASSIFIED` agency compatibility through an authoritative primary representative, privacy-safe public profiles and portfolio media, disabled public contact/network actions, URL-persistent discovery filters, partial dashboard API error handling, and responsive behavior verified across the requested viewport set.

The browser journeys verified in this run covered the customer dashboard, empty/live agency directory, synthetic local agency visibility, agency profile privacy, and responsive overflow. The full two-account journey involving a newly registered customer, corporate onboarding, request creation, supplier quotation, and post-quotation privacy boundary was not executed end-to-end in this run. Local Postgres was also unavailable/unauthorized, so release validation remains conditional.

## B. Database and runtime safety

- Added `HIDDENSTAGE_LOCAL_RUNTIME=1` fail-closed protection. When enabled, only `localhost`, `127.0.0.1`, and `::1` database targets are accepted.
- Added [`start-local.ps1`](../hiddenstage-backend/scripts/start-local.ps1), which clears inherited dotenv selection, selects an explicit local SQLite file, runs `check` and `migrate --noinput`, and binds Django to `127.0.0.1`.
- Runtime evidence used SQLite at `C:\Users\Admin\AppData\Local\Temp\hiddenstage-batch041-runtime.sqlite3`.
- No remote Neon connection, production database, migration, seed, or data mutation was performed.
- `python manage.py check`: passed.
- `python manage.py makemigrations --check --dry-run`: passed; no model drift.

## C. Customer dashboard verification

The dashboard preserves the existing definitions:

| Metric | Definition |
|---|---|
| Open requests | Events with `SUBMITTED` status |
| Quotations received | Customer-visible quotations returned by the quotation endpoint |
| Active commitments | Commitments with `ACTIVE` status |
| Drafts | Events with `DRAFT` status |

Dashboard sections remain truthful when data is empty. Corporate experience navigation and the agency-discovery entry point remain available during data loading. Partial failures in commitments, quotations, or customer profile now show a retryable error state rather than silently presenting an incomplete workspace.

## D. Agency eligibility and historical compatibility

Public agency eligibility requires the account to be active, completed, verified, a manager, and to have a non-empty business name, active service/category, explicit coverage, and a public profile.

Business organization handling:

| Business state | Public result |
|---|---|
| `EVENT_AGENCY` | Eligible when all other gates pass |
| Historical `UNCLASSIFIED` + exactly one authoritative active primary representative for the provider user | Eligible when all other gates pass |
| Historical `UNCLASSIFIED` with zero or ambiguous representatives | Excluded |
| Any other organization type | Excluded |

No business record is reclassified by the discovery path. Directory and detail views share the same eligibility helper.

## E. Discovery routes, filters, pagination, and mobile behavior

- `/providers` and service-category provider routes remain functional.
- Search, locality/city, PIN, and category state are carried in the URL and preserved together when filters change.
- Directory results are deterministically ordered by the existing backend ordering; no new pagination contract was invented in this batch.
- Empty live state renders `No eligible agencies found` and does not create or display fake agencies.
- Directory cards expose only the approved agency summary and `View Profile`.
- The filter panel remains keyboard-operable and stacks on narrow screens; no additional drawer was required.

## F. Profiles, privacy, owner/staff access, and media

- Public provider serializers continue to suppress phone, email, website, Instagram, YouTube, and arbitrary external profile URLs.
- Public portfolio output is allowlisted and media access is now authorization-aware: owners/managed owners may access their media; public consumers may access only public media belonging to an otherwise eligible agency.
- Unpublished/ineligible profiles and unauthorized portfolio media return `404` rather than leaking existence.
- Public profile UI contains only the share action and approved capabilities/coverage. `Add to Network`, private messaging, contact supplier, sign-in-to-contact, request-a-quote, and public team surfaces are absent.
- The existing public team payload remains names-only where the legacy API contract supplies it; no emails, permissions, or private contact fields are exposed. The new profile UI does not render that team surface.
- Residual limitation: free-text descriptions, captions, and image content are not a complete DLP system. Structured contact fields and external-link leakage are controlled, but arbitrary text entered into approved descriptive fields remains a content-review concern.

## G. Browser evidence

Using the shared local browser and the controlled local runtime:

1. Customer dashboard `/app` rendered the welcome state, customer metrics, corporate identity card, six corporate experience links, empty first-request state, and `Explore agencies` entry point.
2. Empty directory `/providers` rendered `0 verified agencies` / `No eligible agencies found`, with only the verified-agency filter and discovery filters; no connection action appeared.
3. A synthetic agency was created only in the isolated local SQLite database. The directory API returned HTTP success with verified agency data, city-level coverage, blank PIN, and no contact fields.
4. The synthetic agency profile rendered approved capabilities and coverage and exposed only `Share`; no contact, messaging, network, quotation, or public team actions appeared.
5. Profile and directory responsive checks were run at widths `320`, `390`, `430`, `768`, `1024`, `1440`, and `1920`. Document width equaled body width at every checked viewport after the overflow fix.

Not completed in this run: the full fresh-registration/customer-onboarding/request/quotation browser journey and an independent second-account privacy journey. Those remain release evidence requirements.

## H. Responsive and accessibility checks

- Narrow viewport horizontal overflow was fixed in the discovery layout and rechecked at all seven target widths.
- Inputs retain labels, radio controls retain fieldset/legend grouping, navigation remains link-based, and profile actions have descriptive accessible names.
- Automated frontend tests and typecheck passed; no new accessibility automation was introduced in this batch.

## I. Automated verification

Commands and results:

```text
Backend: python manage.py check                         PASS
Backend: python manage.py makemigrations --check --dry-run PASS
Backend: python manage.py test --noinput                PASS — 284 tests, 281 passed, 3 skipped
Frontend: npm run typecheck                             PASS
Frontend: npm run test -- --run                         PASS — 13 files, 62 tests
Frontend: npm run build                                 PASS
Frontend: npm run lint                                  PASS; existing repository warnings remain
Capacitor: NODE_OPTIONS=--experimental-strip-types npx cap ls PASS
Git: git diff --check                                   PASS; line-ending warnings only
```

The production-like browser server was not used as a substitute for a remote release environment. Django and Vite were run locally with explicit loopback bindings.

## J. Performance and toolchain notes

- Frontend production build completed successfully. The largest existing JavaScript chunk was approximately `522.00 kB` uncompressed / `119.92 kB` gzip, producing the existing Vite >500 kB advisory rather than a build failure.
- The dashboard uses four independently cached API reads: events, commitments, quotations, and customer profile. Failure handling is now explicit for the non-primary reads.
- Directory/profile requests are single deterministic reads per state; no N+1 regression was observed in the targeted local browser/API checks.
- No dedicated SQL profiler or remote latency measurement was run because no remote database was authorized and the batch does not introduce a new pagination/query contract.

## K. Batch 05 prerequisites — read-only assessment

- Customer/professional connection persistence exists in `CustomerConnection`; it is unique per customer/provider pair.
- Conversations and `ChatMessage` models already exist, but the public release policy keeps customer-manager connections and restricted messaging disabled.
- Conversation and message routes remain present but are protected by the release restrictions and return `410 Gone` in the covered regression tests.
- SSE infrastructure exists as an authenticated per-user `StreamingHttpResponse` stream backed by an in-memory event bus. It is not a durable cross-process event system and should not be treated as production messaging infrastructure without a later design decision.
- Release policy is backend-authoritative through `apps/core/release.py`; automated payments, public parent-vibe switching, customer-manager immediate-active connections, and restricted messaging remain disabled.
- Batch 05 must define the authorized connection state machine, consent/expiry rules, conversation authorization, durable realtime delivery, cross-process deployment behavior, audit/retention policy, and release flags before enabling any customer-to-manager communication.

## L. Files changed for Batch 04.1 closure

- [`hiddenstage-backend/config/settings.py`](../hiddenstage-backend/config/settings.py)
- [`hiddenstage-backend/scripts/start-local.ps1`](../hiddenstage-backend/scripts/start-local.ps1)
- [`hiddenstage-backend/apps/core/test_database_url.py`](../hiddenstage-backend/apps/core/test_database_url.py)
- [`hiddenstage-backend/apps/core/testutils.py`](../hiddenstage-backend/apps/core/testutils.py)
- [`hiddenstage-backend/apps/matching/services.py`](../hiddenstage-backend/apps/matching/services.py)
- [`hiddenstage-backend/apps/matching/test_batch04_discovery.py`](../hiddenstage-backend/apps/matching/test_batch04_discovery.py)
- [`hiddenstage-backend/apps/profiles/views.py`](../hiddenstage-backend/apps/profiles/views.py)
- [`hiddenstage-frontend/src/features/customer/CustomerPages.tsx`](../hiddenstage-frontend/src/features/customer/CustomerPages.tsx)
- [`hiddenstage-frontend/src/features/customer/customer.css`](../hiddenstage-frontend/src/features/customer/customer.css)
- [`hiddenstage-frontend/src/features/discovery/DiscoveryPages.tsx`](../hiddenstage-frontend/src/features/discovery/DiscoveryPages.tsx)
- [`hiddenstage-frontend/src/features/discovery/discovery.css`](../hiddenstage-frontend/src/features/discovery/discovery.css)
- [`hiddenstage-frontend/src/features/public/public-pages.test.tsx`](../hiddenstage-frontend/src/features/public/public-pages.test.tsx)

The worktree contains unrelated prior-batch edits; they were preserved and not reset.

## M. Final verdict

# BATCH 04 CONDITIONALLY CLOSED — EXPLICIT DEVELOPMENT OR RELEASE BLOCKERS REMAIN.

**Development status:** the Batch 04.1 implementation is ready for continued local Batch 05 development.  
**Release blockers:** complete fresh-account and two-account browser journeys, plus an authorized Postgres/release-environment validation, remain outstanding. No production release should be declared until those evidence gaps are closed.
