# Batch 1.1 — Foundation Hardening Report

Date: 2026-12-05

## Outcome

Batch 1.1 is implemented without schema migrations. The backend is now the
authority for the procurement-release policy, sensitive counterpart fields are
removed from connection responses, and unsafe public write paths are disabled
while historical reads remain available.

## Implemented

- Added the centralized release policy in `hiddenstage-backend/apps/core/release.py`:
  corporate-only public market, six corporate experience identifiers, public
  discovery/matching/quotation/commercial-confirmation flags, disabled automated
  payments, immediate-active customer-manager connections, restricted messaging,
  public parent-vibe switching, and public individual/worker/talent marketplaces.
- Added unauthenticated `GET /api/v1/release-config/` and a typed TanStack Query
  client in `hiddenstage-frontend/src/shared/api/backend/release.ts`.
- Restricted public provider discovery, opportunities, quotation eligibility,
  and public provider details to independently discoverable manager profiles.
  Existing provider identities and internal associated-provider networks remain
  readable and usable for internal workflows.
- Removed customer email, phone, address, PIN, locality, state, and bio from
  `CustomerConnectionSerializer` and aligned the frontend API type/UI.
- Disabled new customer-manager connections, new conversations, new messages,
  and simulated payment writes with HTTP 410 responses. Existing conversations,
  invoices, transactions, commitments, and other historical reads remain.
- Removed the simulated payment method and payment initiation UI from the
  frontend; invoice and historical payment views remain read-only.
- Added focused release, privacy, messaging, and payment restriction tests.
- Confirmed the award engine already protects competing acceptance: it locks
  event requirements, requires them to remain open, uses a globally unique
  `CommitmentLine.revision_item`, and translates duplicate races to a conflict.

## Deliberate limitations

- `Event.event_type` remains free text. This batch does not claim complete
  corporate-only event classification enforcement; that requires a later domain
  model/validation decision.
- Worker/talent/individual identities are not deleted or blocked from internal
  onboarding. They are excluded from the public marketplace/discovery surface,
  preserving historical records and private network operation.
- No connection-state lifecycle, payment gateway, migration, or Batch 1.2 work
  was introduced.

## Verification

- `python manage.py check` — PASS.
- `python manage.py makemigrations --check --dry-run` — PASS; no changes detected.
- `python manage.py test --noinput` — PASS; 262 tests, 3 skipped.
- Focused backend hardening suite — PASS; 44 tests.
- `npm run typecheck` — PASS.
- Focused Vitest command using the supported single-worker forks pool — PASS;
  1 file, 7 tests.
- `git diff --check` — PASS.
- `npm run build` — blocked by the existing local `@capacitor/cli` installation:
  `Cannot find module './util/term'`. TypeScript completed before that failure.
- `npx cap ls` — blocked by the same missing Capacitor CLI module.
- Full `npm test` was started with a single-worker pool but produced only the
  jsdom `window.scrollTo()` notice and no completion after the bounded wait; it
  was stopped. The focused suite remains green.

## Follow-up proposal (not implemented)

Batch 1.2 should introduce an explicit market/experience taxonomy and a
connection-state workflow before enabling counterpart contact or restricted
messaging. It should also decide whether internal execution APIs remain private
network capabilities or move behind a separate operational release flag.
