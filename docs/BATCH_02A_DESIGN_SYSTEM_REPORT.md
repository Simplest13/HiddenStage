# Batch 2A — Design System Foundation Report

Date: 2026-12-05

Status: **Complete — awaiting approval before Batch 2B.**

## 1. Scope

Batch 2A was implemented only. The work establishes a shared visual foundation
without changing procurement behavior, authentication, routes, backend models,
release policy, or Capacitor configuration. Batch 2B (the adaptive vibe engine)
has not started.

## 2. Existing frontend audit

### Architecture

- React 19 + TypeScript 7, Vite 8, React Router 7, TanStack Query 5, and
  Capacitor 8 are already established.
- Global CSS is loaded from `src/index.css`; feature and layout CSS are loaded
  by their route components.
- Shared UI lives in `src/shared/ui/` and already contains primitives,
  overlays, navigation, feedback states, toast infrastructure, icons, and a
  theme toggle.
- `AuthProvider` owns the existing light/dark preference, persists it in
  `localStorage`, syncs it to the authenticated settings endpoint, and writes
  `data-theme` on the document root.
- Reduced-motion support already exists in the motion stylesheet and selected
  component styles.

### Findings

- The previous token layer was useful but mixed primitive brand values,
  semantic roles, and legacy aliases in one large global stylesheet.
- Shared buttons, fields, cards, badges, avatars, overlays, tabs, breadcrumbs,
  skeletons, empty states, error states, and toasts were already reusable.
- Missing foundation pieces were loading-button state, outline/ghost action
  variants, icon-button and search-input patterns, a semantic status badge, and
  consistent page/section headers.
- There is no `PRODUCT.md` or `DESIGN.md`; the current implementation and
  approved Batch 1 reports were therefore used as the incumbent visual
  authority. A screenshot capture was not available because starting the local
  Vite server was rejected by the host with Windows `Access is denied`.
- No new UI framework, icon library, font, animation library, or runtime
  dependency was necessary.

## 3. Token architecture

Added `src/shared/ui/design-tokens.css`, imported before the existing global
stylesheet. It defines a canonical `--hs-*` token namespace with:

- HiddenStage primitive brand colors from the approved brief.
- Semantic page, surface, elevated surface, text, muted text, border, focus,
  disabled, selected, success, warning, error, and information roles.
- Light and dark semantic values with `color-scheme` declarations.
- Typography families, a readable type scale, line-height roles, and a 4px
  spacing rhythm.
- Radius, shadow, content-width, page-gutter, control-height, touch-target,
  z-index, and motion-duration/easing tokens.
- Reduced-motion duration fallback.

Existing `--color-*` names remain in place for compatibility with the many
existing screens; the `--hs-*` namespace is the canonical contract for new
foundation work and provides a migration path without a visual or business
logic rewrite.

## 4. Shared component inventory

### Reused and preserved

`Button`, `ButtonLink`, `Input`, `Textarea`, `Select`, `Checkbox`, `Radio`,
`Card`, `CardLink`, `CardButton`, `Badge`, `Avatar`, `AvatarImage`, `Modal`,
`Drawer`, `Tabs`, `Breadcrumb`, `Dropdown`, `Skeleton`, `Spinner`,
`EmptyState`, `ErrorState`, `Toast`, and the existing icon system remain
available through `src/shared/ui/index.ts`.

### Added in Batch 2A

- `LoadingButton`: loading, disabled, and `aria-busy` state with a reduced-
  motion-safe spinner.
- `IconButton`: touch-sized icon action with a required accessible label.
- `SearchInput`: labelled search control with an icon and focus-within state.
- `StatusBadge`: neutral, success, warning, error, and information tones with
  both text and a status marker; meaning is not conveyed by color alone.
- `SectionHeader`: consistent section title, description, and action layout.
- `PageHeader`: consistent page title, optional eyebrow, description, and
  contextual actions.

Button foundation styles now also include `outline` and `ghost` variants.

## 5. Appearance and accessibility

- Light and dark appearance remain independent from market or event concepts.
- Existing user preference behavior was preserved; system appearance remains a
  documented follow-up because the existing preference contract currently
  supports only `light | dark`.
- Focus-visible styling, labelled fields, error descriptions, touch-sized icon
  controls, `aria-busy`, and status text are supported by the new foundation.
- Reduced-motion behavior was added for the new loading and interaction states.
- No claim of complete WCAG 2.2 AA compliance is made. A full audit still needs
  rendered checks across all existing feature CSS, contrast tooling, keyboard
  walkthroughs, and native device validation.

## 6. Modified files

- `hiddenstage-frontend/src/shared/ui/design-tokens.css` — new canonical token
  layer.
- `hiddenstage-frontend/src/shared/ui/foundations.tsx` — new shared foundation
  primitives.
- `hiddenstage-frontend/src/shared/ui/index.ts` — exports foundation
  primitives.
- `hiddenstage-frontend/src/shared/ui/ui.css` — new variants and states.
- `hiddenstage-frontend/src/shared/ui/primitives.test.tsx` — coverage for
  loading, icon, search, and status primitives.
- `hiddenstage-frontend/src/index.css` — imports canonical tokens first.
- `docs/BATCH_02A_DESIGN_SYSTEM_REPORT.md` — this report.

No backend files, database migrations, package manifests, lockfiles, or native
Capacitor files were changed for Batch 2A.

## 7. Dependency and bundle measurements

- Dependency changes: **none**.
- A pre-Batch-2A bundle measurement was not captured, so no unsupported
  before/after delta is claimed.
- Current production build output includes an `index` JavaScript chunk of
  527.42 kB minified (121.21 kB gzip) and emits the repository's existing
  greater-than-500 kB warning. This foundation added no route-level assets.

## 8. Verification

- `npm run typecheck` — **PASS**.
- Changed shared UI test — **PASS**, 1 file / 7 tests.
- Full Vitest command using the repository-compatible worker configuration —
  completed; the PTY wrapper did not return its final summary in two runs. The
  repository baseline was 10 files / 47 tests before the two added assertions;
  the changed test passed independently. A clean full-suite summary should be
  rerun in the next validation pass if required by CI.
- `npm run lint` — **PASS** with existing warnings in unrelated files; no
  warning was reported for the new foundation file.
- `npm run build` — **PASS**; existing large-chunk warning remains.
- `git diff --check` — **PASS**; Git emitted only an existing line-ending
  normalization warning for `LandingPage.tsx`, outside this batch.
- Local screenshot capture — **not available** because the host rejected
  starting the Vite dev server with `Access is denied`.

## 9. Remaining limitations

1. Existing feature styles still use legacy aliases and contain duplicated
   theme overrides; migration should be incremental and visual-regression-led.
2. System theme preference is not yet part of the existing persisted theme
   contract.
3. No automated contrast matrix or native Android/iOS visual run was performed
   in this sub-batch.
4. The existing large JavaScript chunk remains and should be addressed with
   route-level splitting in a performance-focused follow-up.

Batch 2A stops here pending explicit approval to begin Batch 2B.
