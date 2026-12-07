# Batch 1.2 — Multi-Market Domain Foundation Report

Date: 2026-12-05

## A. Build and environment recovery

The original Batch 1.1 blocker was `Cannot find module './util/term'` from the
installed `@capacitor/cli`. Inspection showed an incomplete/corrupted
`node_modules` tree: `npm ls` reported `@capacitor/android` as invalid and the
CLI's `dist/util/term` file was missing, while the lockfile consistently
specified Capacitor 8.6.3.

Recovery used the existing lockfile with `npm ci --ignore-scripts`. No package
versions, lockfile entries, Capacitor identifiers, or native configurations were
changed. Verified versions are `@capacitor/cli`, `core`, `android`, and `ios`
8.6.3; Node is v24.19.0 for the shell, with the Capacitor command also verified
under the repository's Node v22.12.0 runtime using
`NODE_OPTIONS=--experimental-strip-types` because TypeScript 7 config loading
requires Node's native type stripping path.

Results:

- `npm run typecheck` — PASS.
- `npm run build` — PASS; existing large-chunk warning remains.
- `npx cap ls` with the required Node option — PASS; `@capacitor/app@8.1.2`
  is detected for Android and iOS.
- Full Vitest: 10 files, 47 tests — PASS.
- Focused client Vitest: 1 file, 7 tests — PASS.
- The `window.scrollTo` message was a jsdom unimplemented-browser-API warning,
  not an open-handle root cause. A deterministic test-only mock was added in
  `src/test/setup.ts`; full completion remained successful. Vitest's report
  shows module isolation/import cost rather than an unclosed SSE/timer handle.

No Android or iOS native build was claimed or executed.

## B. Domain architecture

Existing procurement models were reused: `events.Event`,
`events.ServiceRequirement`, `profiles.ServiceCategory`, provider/business
profiles, invitations, quotations, revisions, commitments, and network models.
No duplicate procurement or account-role models were introduced.

New models in `events`:

- `Market`: UUID, stable unique `code`, name, description, display order, and
  timestamps.
- `EventCategory`: UUID, protected `market` FK, stable category code/name,
  description, `experience_key`, display order, active flag, timestamps, and a
  unique `(market, code)` constraint.

`Event.event_category` is a nullable protected FK. It is nullable to preserve
historical and ambiguous records. New API event creation requires a valid
enabled category; legacy unresolved records remain readable.

Logical relationship:

```text
Market 1 ── * EventCategory 1 ── * Event
Event 1 ── * ServiceRequirement * ── 1 ServiceCategory
Event ── existing invitations/quotations/commitments/network records
```

Market availability remains authoritative in
`hiddenstage-backend/apps/core/release.py`; the taxonomy tables are registry
data, not authorization flags. Event categories and visual experience keys are
separate from service categories and feature availability.

## C. Migration assessment

Created migrations:

1. `events.0007_eventcategory_market_event_event_category_and_more` — additive
   `Market`/`EventCategory` tables and nullable protected `Event.event_category`.
2. `events.0008_seed_market_taxonomy` — idempotent market/category seeding and
   deterministic legacy classification.

Seed data contains six stable markets and 30 corporate categories. Future
markets have no event categories and are not public. The data migration maps
only exact, explicitly corporate legacy labels such as `Conference`,
`Corporate Dinner`, and `Technology Summit`. Ambiguous values such as
`Festival`, `Wedding`, `Private dinner`, and bare `Exhibition` remain null.
The reverse operation intentionally preserves seeded rows and event history.

`makemigrations --check --dry-run` reports no pending model changes. The full
Django test database applied both migrations successfully. No production
database was connected to or modified; no database reset or destructive
rollback was performed. Classification counts were not taken from production;
the migration intentionally leaves the count to be measured per deployment
database during its isolated rollout review.

Rollback implication: the additive migration can be reverted only under an
explicit data-preservation review because removing taxonomy tables would remove
the new classification relation. The provided reverse operation does not erase
commercial records.

## D. Corporate taxonomy

Enabled market: `CORPORATE` only.

Corporate categories (all seeded with the indicated experience):

- `EXECUTIVE`: `CONFERENCE`, `LEADERSHIP_SUMMIT`, `BOARD_MEETING`, `SEMINAR`,
  `CORPORATE_TRAINING`.
- `BRAND_ACTIVATION`: `PRODUCT_LAUNCH`, `BRAND_ACTIVATION`,
  `PROMOTIONAL_CAMPAIGN`, `ROADSHOW`, `EXPERIENTIAL_MARKETING`.
- `GALA`: `ANNUAL_DAY`, `AWARDS_CEREMONY`, `CORPORATE_DINNER`,
  `RECOGNITION_EVENT`, `COMPANY_ANNIVERSARY`.
- `EXPO`: `TRADE_SHOW`, `EXHIBITION`, `BUSINESS_EXPO`, `NETWORKING_EVENT`,
  `INDUSTRY_CONVENTION`.
- `CONNECT`: `TEAM_BUILDING`, `EMPLOYEE_ENGAGEMENT`, `CORPORATE_RETREAT`,
  `COMPANY_OFFSITE`, `EMPLOYEE_FAMILY_DAY`.
- `INNOVATION`: `TECHNOLOGY_SUMMIT`, `CORPORATE_HACKATHON`,
  `INNOVATION_WORKSHOP`, `DEVELOPER_CONFERENCE`, `STARTUP_SHOWCASE`.

Future markets `SHAADI`, `CELEBRATION`, `FESTIVAL`, `CULTURAL`, and `CAMPUS`
are registry-only and commercially disabled.

The initial service eligibility policy is centralized and conservative:
`planning`, `music-and-performance`, `dj-and-sound`, `videography`, and
`photography` are treated as agency/AV-production launch mappings. Other stored
service categories remain available for future review. The `other` custom
requirement path remains a review-only compatibility path and is not used for
public provider discovery or independent matching.

## E. API contracts

Added read-only public endpoints:

- `GET /api/v1/catalog/markets/`
- `GET /api/v1/catalog/event-categories/`
- `GET /api/v1/catalog/event-categories/?market=CORPORATE`

Future-market queries return an empty public list. Responses contain stable
codes, labels, descriptions, display ordering, market, and experience keys.

The existing `GET /api/v1/release-config/` now includes enabled event-category
codes and public service-category codes in addition to the prior release flags.

New event request example:

```json
{
  "event_category": "LEADERSHIP_SUMMIT",
  "event_type": "Leadership Summit",
  "requirements": [{"category": "planning", "title": "Event agency"}]
}
```

The backend rejects missing, unknown, disabled, or non-corporate categories;
frontend state cannot bypass these checks. Historical reads still expose the
legacy `event_type` and nullable `event_category_code`.

Public feed, matching, city opportunities, invitations, quotation creation,
quotation item updates, and award acceptance now require an eligible normalized
corporate event. Existing historical records remain readable through their
authorized ownership/participant paths.

## F. Frontend integration

Updated typed API contracts in
`hiddenstage-frontend/src/shared/api/backend/types.ts` and
`hiddenstage-frontend/src/shared/api/backend/events.ts` for markets, corporate
experiences, event categories, event reads, and normalized event writes.

`EventPages.tsx` now loads corporate categories from the backend, renders only
those categories, submits `event_category`, and keeps `event_type` as a
compatibility display value. Free-text event-category overrides and future
markets are not exposed. Taxonomy load failures display a retryable error and
do not silently select a client-side fallback.

Capacitor configuration and Android/iOS identifiers were unchanged. No dashboard
redesign or Vibe Engine was implemented.

## G. Security and regression validation

- Corporate-only taxonomy/API tests: PASS, including disabled future-market
  queries and invalid direct event writes.
- Historical/ambiguous classification behavior: preserved by nullable FK and
  exact-label-only migration mapping.
- Public matching/discovery/invitation/quotation gates: covered by existing
  suite plus updated fixtures.
- Contact privacy, payment restriction, connection restriction, and messaging
  restriction tests: PASS.
- Backend full suite: **266 passed, 3 skipped**.
- Frontend full Vitest: **47 passed across 10 files**.
- Frontend typecheck: PASS.
- Production build: PASS.
- Capacitor plugin listing: PASS with required Node type-stripping option.
- `git diff --check`: run as final validation target; no intentional whitespace
  errors are expected.

Private manager network administration remains available to authorized users.
Independent worker/talent marketplaces remain disabled. Existing internal
worker assignments remain private operational capabilities; whether those APIs
should receive a separate internal release flag is an unresolved follow-up and
was not expanded into a new execution workflow.

## H. Change summary

Created:

- `events` taxonomy models and migrations.
- Taxonomy regression tests.
- Typed frontend category fields and test updates.
- This report.

Modified:

- Central release policy and release-config contract.
- Event serializers, views, services, admin, matching, invitations, quotations,
  and commitments eligibility checks.
- Event creation frontend and Vitest setup.
- Existing tests/fixtures to use normalized corporate categories where they
  represent new commercial writes.

Dependencies changed: none. `package-lock.json` was not changed. `node_modules`
was restored from the existing lockfile only.

Migrations created: two additive `events` migrations; no destructive migration.

Remaining blockers/follow-up:

- Measure classification counts per isolated deployment database before rollout.
- Decide the internal release boundary for private execution APIs.
- Later define stricter database-level requirements after the compatibility
  period; do not make unresolved historical rows non-null automatically.
- Keep payment gateway, connection lifecycle, Vibe Engine, and non-corporate
  activation outside this batch.

Recommended Batch 2 prerequisites are review/approval of the migration and
backfill counts, PostgreSQL-specific migration verification, and a separate
decision on secure connection lifecycle semantics.
