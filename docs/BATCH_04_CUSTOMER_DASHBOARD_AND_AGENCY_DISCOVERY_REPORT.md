# Batch 04 — Customer Dashboard, Corporate Exploration and Agency Discovery

## A. Scope and safety

Batch 04 was implemented against the existing corporate market and existing `/app` shell. No Neon branch, remote database, production database, schema migration, payment flow, onboarding redesign, connection lifecycle, or messaging capability was introduced.

Validation used the repository's isolated SQLite test configuration. The local Postgres Docker engine was unavailable, so no local Postgres run was attempted.

## B. Baseline

- Backend baseline before the batch: `python manage.py test --noinput` — 279 tests, 276 passed, 3 skipped.
- Frontend baseline before the batch: `npx vitest run --pool=threads --maxWorkers=1 --reporter=dot` — 13 files, 62 tests passed.
- Django system checks were clean.

## C. Customer dashboard

The existing customer home route remains `/app`. The dashboard now retains backend-derived request, quotation, commitment, and draft counts and adds:

- corporate identity readiness and settings action;
- six corporate experience entry points;
- a verified-agency discovery action;
- empty/loading/error behavior through existing shared UI patterns;
- responsive experience tiles and keyboard-visible focus states.

No fabricated metrics, agencies, reviews, or activity were added.

## D. Corporate experience exploration

The dashboard reuses the existing corporate experience taxonomy and Vibe Engine content for Executive, Brand Activation, Gala, Expo, Connect, and Innovation. Existing public experience routes remain the source of truth; no non-corporate market was added.

## E. Agency directory

`/providers` now consumes live directory data only. The UI:

- presents verified event agencies, not workers, talent, individuals, or associated providers;
- keeps search, service-category, city/locality filters in the URL;
- removes customer network/connection actions;
- removes fictional fallback cards from the agency directory;
- gives an accurate empty state when no eligible agency matches.

## F. Backend eligibility and privacy

Public directory and detail access now require an active user, completed verified manager profile, active event-agency organization, active public service, explicit coverage, and a published profile. Directory payloads no longer expose PIN codes. Public detail responses retain approved portfolio visibility but suppress contact, website, Instagram, YouTube, and portfolio external URLs. Existing owner/staff authorization remains intact.

## G. Tests added

Added `apps/matching/test_batch04_discovery.py` covering:

- eligible agency inclusion and unclassified-provider exclusion;
- unpublished profile denial;
- directory PIN and profile contact/social-link privacy.

## H. Validation after implementation

- `python manage.py test apps.matching.test_batch04_discovery --noinput` — 3 passed.
- `npx tsc --noEmit` — passed.
- Full backend suite after the final patch: `python manage.py test --noinput` — 282 passed, 3 skipped.
- Full frontend suite after the final patch: `npx vitest run --pool=threads --maxWorkers=1 --reporter=dot` — 13 files, 62 passed.
- Frontend typecheck after the final patch: `npx tsc --noEmit` — passed.

## I. Browser journeys

The shared browser tab was reachable on the stale settings view, but the local Vite runtime refused a fresh navigation with `ERR_CONNECTION_REFUSED` after the isolated server start attempt. No remote/production browser data was used; browser closure remains pending a stable local runtime.

## J. Responsive and accessibility notes

Existing shared inputs, buttons, links, cards, focus rings, loading spinners, error states, and empty states were reused. The new experience grid collapses from three columns to two and then one column. All new actions are links/buttons with visible labels and keyboard focus.

## K. Performance notes

The dashboard keeps existing per-resource stale-while-revalidate cache keys. The directory uses the existing API cache helper and backend query cache. No eager image generation or unbounded client-side agency fallback remains in the directory.

## L. Deferred items

No connection creation, direct messaging, contact disclosure, payment, Batch 05 work, or new database migration was activated.

## M. Verdict

**Conditionally closed.** The implementation and automated validation are complete in the isolated SQLite environment. PostgreSQL/Docker and a final real-browser run were not completed in this environment, so production-equivalent closure remains pending those checks.
