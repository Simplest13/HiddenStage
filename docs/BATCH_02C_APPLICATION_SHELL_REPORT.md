# Batch 02C — Application shell report

## Scope

Batch 02C establishes the shared application shell and role-based navigation
architecture. It stops before Batch 2D and does not redesign the public landing
page or change backend schemas, migrations, or APIs.

## Delivered

- Added release-aware navigation filtering in
  `hiddenstage-frontend/src/layouts/workspaceConfig.ts`.
- Preserved customer, provider, associated-provider, business, and admin shell
  architectures while hiding disabled connection, messaging, execution, and
  worker-marketplace items when authoritative release flags are false.
- Added `RequireReleaseFeature` route protection for customer-manager network
  and provider customer-network URLs. Direct navigation therefore cannot
  activate disabled messaging or connections.
- Disabled `AccountControls` messaging polling and UI unless
  `restricted_messaging` is explicitly enabled.
- Corrected authenticated workspace logo destinations to role home routes;
  the logo is never a sign-out control.
- Added persistent desktop sidebar collapse state, accessible labels/tooltips,
  mobile quick navigation, and safe-area-aware shell spacing in
  `hiddenstage-frontend/src/layouts/shell.css`.
- Kept explicit sign-out, notification controls, theme controls, and the
  existing public shell integration points.
- Updated `PRODUCT.md` with the approved discovery, award, private-network,
  corporate-representative, procurement boundary, and three-stage Bengaluru
  commercial validation decisions.
- Added focused navigation release-filtering tests.

## Responsive behavior

The existing single Capacitor web application remains the mobile architecture.
The shell now supports desktop sidebar collapse, drawer behavior at compact
widths, bottom quick navigation on mobile, safe-area top/bottom insets, and
content padding that prevents bottom navigation overlap. Existing hardware-back
and router behavior were not replaced.

## Verification

- `npm run typecheck` — PASS.
- Full Vitest: `npx vitest run --pool=threads --maxWorkers=1 --reporter=verbose`
  — PASS, **11 test files / 56 tests**.
- Focused shell/navigation tests — PASS, 2 tests.
- Focused route/provider tests — PASS, 2 files / 20 tests.
- `npm run lint` — PASS with pre-existing repository warnings; no lint errors.
- `npm run build` — PASS; Vite production build completed successfully.
- `npx cap ls` with `NODE_OPTIONS=--experimental-strip-types` — PASS;
  Capacitor App 8.1.2 detected for Android and iOS.
- `git diff --check` — PASS; only the existing LandingPage line-ending warning
  was reported.

## Visual/runtime note

The shared browser page confirmed the public homepage DOM before the final
shell edits. A fresh post-edit dev-server smoke capture could not be completed
because the local Vite process was no longer available and the host rejected
the attempted restart. Automated route, shell, build, and type checks passed.

## Deferred to Batch 2D

No public landing-page redesign, advanced event workspace redesign, new
messaging lifecycle, payment activation, or execution-management release was
started in this batch.
