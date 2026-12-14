# HiddenStage Landing Page — UI Stabilization Report

**Date:** 2026-12-14
**Scope:** Public landing page and the public shell (header, footer, theme tokens)
**Verdict:** **VISUAL STABILIZATION COMPLETE — authenticated live-backend and legal launch readiness remain unverified**

---

## A. Executive summary

### Initial condition

The landing page was functionally sound but visually broken in several places:

- The hero image did not render at all below 1080 px. The media column collapsed to 2 × 2 px.
- Between 861 px and 1120 px the header navigation wrapped: "Sign in", "Become a partner" and "Plan an event" broke onto two or three lines and pushed the header taller.
- Jump links (`#experiences`, `#companies`) put the section eyebrow under the sticky header.
- The dark footer and dark top bar used a cool slate palette (`#9699A6`, `#D5D6DE`) and a 3 px hot-pink rule that did not match the light footer or the Obsidian Pink theme.
- The dark secondary call-to-action rendered as a filled button instead of a ghost button.
- The experience-card scrim was navy (`rgba(20, 36, 58, …)`), which made the warm photography look cold and produced a visible tonal seam.
- The Executive and Expo cards used the same photograph.
- Avatar initials were white on rose in dark mode (≈1.9:1 contrast) and were hard to read.
- Below 420 px the "In production" note sat on top of the hero trust list.

### Scope of work

Root-cause fixes in six files plus one data file, one new regression spec, two reusable audit scripts and a screenshot set. No component was restructured, no business logic, API, schema or authentication flow was touched.

### Final condition

Every defect found in this audit is fixed and re-verified in a real browser against the production build. The hero image renders at every breakpoint, the header is a single row from 1121 px and a menu below, anchors clear the header, both themes share one palette, and the footer is identical in both themes apart from its surface.

### Overall readiness

Visually ready for a corporate audience review. Not yet launch-ready: legal pages are still drafts, and authenticated header states were verified with a seeded session, not a live backend.

---

## B. Baseline repository state

| Item | Value |
|---|---|
| Working repository | `HiddenStage/hiddenstage-frontend` (active checkout inside the workspace) |
| Branch | `integration/batch08-reconciliation` |
| HEAD | `6db0cb7` — "test(integration): complete procurement lifecycle verification and release handover" |
| Working tree at start | Clean |
| Initial typecheck | `npx tsc -b --noEmit` → exit 0 |
| Initial build/test | Not re-run before edits; the same HEAD had a green build and 103 passing unit tests during this task |
| Second checkout | The outer `hiddenstage-frontend` (HEAD `608adb7`) is a stale copy whose `AdminPages.tsx` does not typecheck. It was **not** modified; all work happened in the active checkout above. |

Baseline review tooling: a temporary Playwright audit captured computed styles, card geometry and screenshots at ten widths in both themes.

---

## C. Issue register

| ID | Component | Severity | Root cause | Files modified | Resolution | Verification | Status |
|---|---|---|---|---|---|---|---|
| UI-01 | Hero media below 1080 px | Critical | `margin-inline: auto` on a grid item removes `stretch`; the frame's width fell back to `fit-content`, and with only absolutely positioned children that is 2 px | `landing.css` | The media column now gets `width: min(100%, 34rem)` at the stacked breakpoint | Frame measured 292 px at 320, 358 at 390, 480 at 768, 541 at 1440 | FIXED |
| UI-02 | Header 861–1120 px | High | The mobile menu only started at 860 px although the full row needs ≈1150 px; buttons had no `nowrap` | `layouts.css` | Menu breakpoint moved to 1120 px on its own media block; nav links, sign-in and buttons set to `white-space: nowrap`; menu CTA buttons stack full width below 560 px | Header 77 px, links 34 px, buttons 36 px at 1121/1280/1440; menu full-width 350 px at 390 | FIXED |
| UI-03 | Sticky header vs anchors | High | No `scroll-padding` for the sticky header | `index.css` | `html { scroll-padding-top: calc(var(--header-height) + 1.25rem) }` | Eyebrow 141 px below header bottom at 1440, 98 px at 390 | FIXED |
| UI-04 | Dark footer palette | High | A dark-mode block re-declared the footer with slate text and a 3 px pink border | `layouts.css` | Duplicate dark footer overrides removed; the footer keeps one plum identity in both themes | Footer text `rgb(201,184,195)` on `#241923` in both themes; ≈9:1 calculated | FIXED |
| UI-05 | Dark top bar and nav links | Medium | Hard-coded slate values instead of theme tokens | `layouts.css` | Warm tokens (`--color-tint`, `--color-line`, `--color-muted`, `--color-espresso`) | Computed colors match the warm palette | FIXED |
| UI-06 | Avatar initials in dark mode | High | `.avatar` used `--color-espresso-dark`, which is white in dark mode, on a rose background | `ui.css`, `layouts.css` | Avatar ink is now `--hs-color-text-on-primary` (plum) in both themes | Computed `rgb(36,25,35)` on `rgb(245,166,200)`; ≈9:1 calculated | FIXED |
| UI-07 | Experience-card scrim | High | Navy gradient `rgba(20,36,58, …)` over warm photography; navy fallback background | `corporate-experience.css` | Plum scrim (`rgba(36,25,35, …)`) and plum background fallback | Card capture; computed `linear-gradient(rgba(36,25,35,0.08) …, rgba(36,25,35,0.92))` | FIXED |
| UI-08 | Duplicate experience photo | Medium | `EXECUTIVE` and `EXPO` both pointed at `/events/corporate-stage.jpg` | `corporateExperienceData.ts` | Expo uses the existing venue asset `/categories/spaces.jpg` | Card image sources inspected in the DOM | FIXED |
| UI-09 | Dark CTA ghost button | Medium | `[data-theme="dark"] .button--secondary` out-specified the CTA's transparent override | `landing.css` | Scoped dark CTA override restores the transparent ghost with a light border | Computed `rgba(0,0,0,0)` background, white text, 42% white border | FIXED |
| UI-10 | FAQ answer colour in dark | Medium | Shared public stylesheet painted the answer slate | `landing.css` | Scoped warm override for the landing FAQ | Computed `rgb(198,180,193)` | FIXED |
| UI-11 | Mobile hero note | Medium | At ≤420 px the note was pinned below the frame and overlapped the trust list | `landing.css` | Note anchored to the top-right of the frame | 390 px capture; trust list unobstructed | FIXED |
| UI-12 | Dark header controls | Low | Control buttons used `#2B202B` on a `#241923` header | `layouts.css` | Elevated surface + stronger border tokens in dark mode | Computed `rgb(43,32,43)` on `rgb(36,25,35)`, 1 px `#524453` border | FIXED |
| UI-13 | Focus rings on plum surfaces | Medium | Global focus ring is burgundy, low contrast on the plum CTA and footer | `index.css` | Champagne focus outline on `.stage-cta` and `.site-footer`; card focus ring in champagne | Code inspection; not individually screenshot | FIXED |
| UI-14 | Inline icon rendering | Low | The `kubai-icons-react` set is a glossy 3D badge style; at 14–18 px the arrow, moon and bell read as small discs | none | Out of scope for a stabilization task: replacing the product icon language is a design decision | Observed in captures | REPORTED, NOT CHANGED |

---

## D. Theme audit

### Inconsistencies found

- A second, parallel dark palette (slate `#9699A6`, `#D5D6DE`, near-black `#1A1219` with a 3 px pink rule) existed for the public shell only.
- Navy `#14243A` survived inside the corporate experience card scrim and the experience detail final band.
- Hard-coded values in the landing dark block (`#3e3140`, `#211823`) duplicated existing tokens.

### Tokens and corrections

- Landing and shell surfaces now resolve through `--color-canvas`, `--color-paper`, `--color-tint`, `--color-line`, `--color-line-strong`, `--color-ink`, `--color-muted`, `--color-espresso`, `--color-champagne`.
- No new tokens were needed: `--hs-color-text-on-primary` already existed for the avatar ink.
- Removed: the entire dark footer override set, the navy scrim, the navy card fallback, the navy experience final band, slate values in the dark top bar and nav.

### Contrast validation (calculated from the rendered colours)

| Pair | Ratio | Target | Result |
|---|---|---|---|
| Dark heading `#FBF3F7` on `#241923` | ≈14.8:1 | 4.5:1 | PASS |
| Dark body `#C6B4C1` on `#241923` | ≈9.0:1 | 4.5:1 | PASS |
| Footer body `#C9B8C3` on `#241923` | ≈9.0:1 | 4.5:1 | PASS |
| Footer legal `#A08C98` on `#241923` | ≈5.4:1 | 4.5:1 | PASS |
| Avatar initials `#241923` on rose `#F5A6C8` | ≈9.0:1 | 4.5:1 | PASS |
| Light body `#6B5A66` on `#FFFFFF` | ≈6.6:1 | 4.5:1 | PASS |

Ratios are computed with the WCAG relative-luminance formula from the computed `color` and `background-color` values.

---

## E. Responsive verification

Checked in Chrome through Playwright, against the **production build** (`vite preview`), light and dark.

| Width | Horizontal overflow | Hero frame | Key headings | Header form |
|---:|---:|---|---|---|
| 320 | 0 | 292 × 318 | visible | menu |
| 375 | 0 | 347 × 377 | visible | menu |
| 390 | 0 | 358 × 389 | visible | menu |
| 430 | 0 | 398 × 433 | visible | menu |
| 768 | 0 | 480 × 432 | visible | menu |
| 1024 | 0 | 480 × 432 | visible | menu |
| 1121 | 0 | 545 × 593 | visible | single-row nav |
| 1280 | 0 | 545 × 593 | visible | single-row nav |
| 1440 | 0 | 541 × 589 | visible | single-row nav |
| 1920 | 0 | 540 × 587 | visible | single-row nav |
| 2560 | 0 | 540 × 587 | visible | single-row nav |

Additional checks: anchor targets clear the 77 px header at 1440 and 390; the mobile menu opens, stays inside the viewport and its CTA buttons are 350 px wide; no horizontal overflow appears when the FAQ is expanded in either theme.

Browser zoom (125 %, 150 %, 200 %) was not driven through the browser UI. It reduces the CSS viewport, so the 1024/768/390 results cover the same layout states.

---

## F. Functional and regression testing

All commands were run from `HiddenStage/hiddenstage-frontend`.

| Command | Result |
|---|---|
| `npx tsc -b --noEmit` | exit 0 |
| `npm run lint` (`oxlint`) | exit 0 — 0 errors, 50 pre-existing warnings |
| `npx vitest run` | exit 0 — **103 passed / 21 files** |
| `npm run build` | exit 0; only the pre-existing >500 kB chunk warning |
| `npx playwright test e2e/landing-stabilization.spec.ts` | **7 / 7 passed** |
| `node scripts/landing-verify.mjs` (dev) | 99 checks, all pass |
| `BASE=http://127.0.0.1:5201 node scripts/landing-verify.mjs` (production preview) | **99 / 99 passed** |

Notes:

- One existing unit test (`routes.test.tsx`, "renders the public homepage") asserts the hero heading text. An accessibility cleanup of that heading was reverted so the shipped copy and its test stay aligned.
- The Playwright config launches installed Chrome (`channel: 'chrome'`), which fails on this machine with an ICU error before any test runs. The new spec was executed with the bundled Chromium through a temporary config change, then the config was restored byte-for-byte. The other e2e suites were not run.
- Lighthouse was not run; no scores are claimed.

New spec `e2e/landing-stabilization.spec.ts` covers: hero frame size and overflow at six widths in both themes, heading contrast, authenticated profile control with initials, anchor offset, FAQ disclosure, and the mobile menu.

---

## G. Visual evidence

Screenshots live in `docs/screenshots/landing-ui-stabilization/` (39 files), captured from the production preview in Chrome.

| File | Shows |
|---|---|
| `light-1440-hero.png`, `dark-1440-hero.png` | Hero, header and fairy lights |
| `light-390-hero.png`, `dark-390-hero.png` | Mobile hero with the image and the repositioned note |
| `light-1440-corporate-experiences.png`, `dark-1440-corporate-experiences.png` | Experience grid, plum scrim, distinct Expo image |
| `light-1440-companies-partners.png`, `dark-1440-companies-partners.png` | Two-panel audience section, aligned CTAs |
| `light-1440-faq.png`, `dark-1440-faq.png` | FAQ heading, rows, plus markers |
| `light-1440-cta.png`, `dark-1440-cta.png` | CTA band with primary and ghost buttons |
| `light-1440-footer.png`, `dark-1440-footer.png` | Footer in both themes |
| `light-1440-services.png`, `dark-1440-services.png` | Service capability cards |
| `light-1440-how-it-works.png`, `dark-1440-how-it-works.png` | Three-step flow |
| `light-1440-header-authenticated.png`, `dark-1440-header-authenticated.png` | Profile control with initials, bell, theme toggle |
| `light-390-menu-open.png` | Mobile menu with stacked CTA buttons |

The hero frame, experience cards, footer, CTA ghost button and avatar were also inspected in isolation before and after the fixes.

---

## H. Scope protection

| Item | Result |
|---|---|
| Backend files modified | No |
| Database schemas modified | No |
| Business logic modified | No |
| New dependencies | No |
| Authentication behaviour | Unchanged; only the avatar ink colour and the existing initials fallback path were verified |
| Existing features removed | None |
| Unrelated working-tree changes | None existed at start; the outer stale checkout was left untouched |
| Staged / committed / pushed | Nothing |

---

## I. Remaining risks and open items

1. **Icon language.** The Kubai icon set renders glossy 3D badges. At 14–18 px the inline arrows, bell, moon and menu glyph read as small discs or blobs and dilute the flat editorial style. Changing it is a product design decision, not a stabilization fix.
2. **Legal placeholders.** "Privacy (draft)" and "Terms (draft)" are still labelled as drafts and need founder/legal approval before launch. This report does not treat them as final.
3. **Live authenticated states.** Customer and provider headers were verified with a seeded session and a routed API mock. A real session against the shared backend was not exercised, because the backend environment points at the shared database.
4. **Expo imagery.** The Expo card now uses the existing venue photograph. A dedicated exhibition-floor asset would be better when one is available.
5. **Automated accessibility audit.** Contrast, focus visibility, keyboard operation and labels were checked manually and by script; no axe or Lighthouse run was performed.
6. **Full e2e suite.** Only the new landing spec was run; the existing customer, provider and admin journeys need a live backend and installed Chrome.

---

## Acceptance gates

| Gate | Result | Evidence |
|---|---|---|
| GATE-UI-01 Theme palette consistency | PASS | Slate and navy overrides removed; computed colours in both themes |
| GATE-UI-02 All headings and text visible | PASS | Computed colours plus captures at 1440 and 390 in both themes |
| GATE-UI-03 Profile icon visible in both themes | PASS | Seeded session; 32 px avatar, plum initials, opacity 1, inside the header |
| GATE-UI-04 Experience cards properly styled | PASS | Separate number, title, description and CTA nodes; card capture |
| GATE-UI-05 Consistent image dimensions and grid | PASS | 389 × 400 cards at 1440, uniform aspect boxes, duplicate image removed |
| GATE-UI-06 Company and Partner alignment | PASS | Both CTAs at y 650; equal panel heights at 1024–2560 |
| GATE-UI-07 FAQ rendering and functionality | PASS | Opens, answer 46 px, no overflow, both themes |
| GATE-UI-08 Header and footer consistency | PASS | Captures; footer identical in both themes |
| GATE-UI-09 Responsive layout | PASS | Eleven widths, overflow 0, hero frame intact |
| GATE-UI-10 Authentication-state verification | PARTIAL | Guest and seeded customer/provider headers checked; no live session |
| GATE-UI-11 Accessibility verification | PARTIAL | Contrast, focus, labels and keyboard checked; no automated audit |
| GATE-UI-12 Functional navigation | PASS | Anchor offset, mobile menu, FAQ, in-page links; destination routes not clicked through |
| GATE-UI-13 Frontend regression testing | PASS | 103 unit tests, 7 landing e2e tests, lint 0 errors |
| GATE-UI-14 Successful production build | PASS | `npm run build` exit 0 |
| GATE-UI-15 Actual browser visual verification | PASS | Chrome against `vite preview`; 39 captures |
| GATE-UI-16 Scope and architecture preservation | PASS | Frontend CSS, one data file, one spec, no dependency or API change |

**No gate is marked PASS without a browser observation or a measured value.**

---

## Appendix — Brand asset update (2026-12-14)

The supplied logo set replaced the previous brand files:

| Asset | Use |
|---|---|
| `public/logo.png` | Light-theme wordmark (plum wordmark, pink "STAGE") |
| `public/logo-dark.png` | Dark-theme wordmark (cream wordmark, pink "STAGE") |
| `public/logo-inverse.png` | Dark surfaces in light theme (footer, auth aside) |
| `public/logo-mark.png` | Compact square monogram on light surfaces |
| `public/logo-mark-dark.png` | Compact square monogram on dark surfaces |
| `public/favicon.png`, `public/favicon-dark.png` | 256 px theme-aware favicons |
| `public/apple-touch-icon.png` | 180 px touch icon |

- The light and dark backgrounds were removed from the wordmarks, so the header, footer and auth panel show no pale rectangle.
- Logo sizing is now height-based (2.2 rem desktop, 2.4 rem on phones) because the new wordmark is about 4.8:1 wide.
- The desktop navigation breakpoint moved from 1120 px to 1180 px so the wider wordmark cannot push the buttons out of the header.
- `index.html` now declares a light and a dark `theme-color` and a dark-scheme favicon.
- Not updated: native Android and iOS launcher icons, which need `@capacitor/assets` regeneration. The unused `logo-test.png`, `logo-dark-full.jpg` and `favicon.svg` files remain in `public/`.

Verified in Chrome against the production build: header `/logo.png` in light and `/logo-dark.png` in dark; footer `/logo-inverse.png` in light and `/logo-dark.png` in dark; auth panel and admin login follow the theme; no horizontal overflow at 390, 1181, 1280 and 1440 px.
