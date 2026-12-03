# HiddenStage motion system

Status: **Batches 1–3 complete** (foundation, landing, service discovery).
Customer, manager, provider and mobile motion build on this layer in later
batches.

## Stack audit

- React 19 + Vite 8 + TypeScript, React Router 7, TanStack Query.
- Styling is plain CSS with design tokens in `src/index.css`; per-feature CSS
  files. No CSS-in-JS, no utility framework.
- **No animation library is installed** (no Framer Motion, GSAP, Lottie,
  React Spring). Batch 1 deliberately adds none: CSS transitions/keyframes and
  IntersectionObserver cover the planned work at a fraction of the bundle and
  main-thread cost.
- Mobile is **Capacitor 8** (`android/`, `ios/`) wrapping the same React build.
  There is no React Native/Expo project, so Reanimated, Gesture Handler and
  Lottie do not apply. Native haptics would require `@capacitor/haptics` and is
  a Batch 6 decision.
- Existing motion before this batch: fairy-light twinkle/sway, skeleton
  shimmer, spinner, button/card hover transitions. No scroll reveals, no page
  transitions, no motion tokens; timings were hardcoded per file (140–320ms).

## Tokens

Defined once in `src/shared/motion/motion.css` and imported at the top of
`src/index.css`.

| Token | Value | Use |
| --- | --- | --- |
| `--motion-duration-instant` | 120ms | press feedback |
| `--motion-duration-fast` | 180ms | hover, small state changes |
| `--motion-duration-base` | 240ms | dropdowns, tabs, inline panels |
| `--motion-duration-slow` | 320ms | modals, drawers, page changes |
| `--motion-duration-reveal` | 560ms | scroll reveals |
| `--motion-duration-hero` | 950ms | cinematic hero crossfades |
| `--motion-ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | UI state changes |
| `--motion-ease-entrance` | `cubic-bezier(0.16, 1, 0.3, 1)` | reveals, overlays |
| `--motion-ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | dismissals |
| `--motion-ease-soft` | `cubic-bezier(0.33, 0, 0.2, 1)` | decorative drift |
| `--motion-stagger-step` | 70ms | list/grid stagger |
| `--motion-distance-sm/md/lg` | 8 / 18 / 32px | reveal travel |

## Patterns

- `.motion-press` — 0.985 scale on `:active`. Buttons only, never cards that
  contain forms.
- `.motion-lift` — 2px lift plus shadow on hover/focus. Marketing cards and
  optional dashboard tiles; not table rows.
- `.motion-reveal` + `<Reveal>` — scroll-triggered fade/rise. Reveals once by
  default (no replay when scrolling back). Use `delay` for 60–90ms stagger.
- `.overlay` / `.modal` / `.drawer` / `.toast` — mount transitions applied
  globally by `motion.css`, so every existing dialog gains them without markup
  changes.

```tsx
import { Reveal } from '../../shared/motion'

<Reveal as="section" delay={80}>
  <h2>Featured professionals</h2>
</Reveal>
```

## Rules

- Marketing (landing, service discovery, about) may use the full vocabulary.
- Customer workspace: functional transitions only — wizard steps, progress,
  cards expanding, success feedback. No continuous decoration.
- Manager and provider workspaces: state-change feedback, overlays, skeletons.
  No fairy lights, particles, ribbons or looping glow.
- Never animate layout-affecting properties (`height`, `top`, `left`, `width`)
  where `transform`/`opacity` will do; do not animate table rows en masse.
- Every animated interaction must remain usable by keyboard and must not delay
  form submission, uploads or navigation.

## Reduced motion

- `useReducedMotion()` tracks the OS preference live.
- `Reveal` renders revealed and unanimated when the preference is set.
- `src/index.css` keeps the global guard (animation/transition durations
  flattened, smooth scrolling disabled) as a safety net for any animation that
  forgets its own guard.
- The fairy lights already switch off their twinkle/sway under the preference.
- Auth decoration, discovery tiles, directory cards, tab panels and the
  lightbox each carry their own `prefers-reduced-motion` block.

## Service discovery (Batch 3)

- Category tiles and directory cards enter with `<Reveal>` and a 70ms stagger,
  wrapped so the reveal transform never competes with the hover lift.
- Hover and keyboard focus are equivalent (`:focus-within`): the media gains a
  warm radial wash, the icon ring or monogram scales, the title shifts to
  burgundy/rose, and the card lifts 2–3px.
- Filters show selection with a tinted row; the active tab grows a 3px bar via
  `transform: scaleX(0 → 1)` and the panel underneath fades up 10px.
- Gallery and project grids stagger in with `animation-fill-mode: backwards`, so
  the finished animation never overrides the image zoom on hover.
- The lightbox fades in, and each photo cross-fades because the image is keyed
  by URL. Gallery tiles are keyboard operable (Enter/Space) with a visible
  focus ring.

## Auth surface

The auth shell keeps one closed ambient set (drifting aura, rising motes, slow
rings, staggered copy, card edge shimmer). Review notes from the visual pass:

- Small accent text in the light card (eyebrows, password toggle, switch link,
  support link) uses burgundy; the coral token measures 2.7:1 on white.
- The closing quote uses higher specificity than the aside paragraph rule so it
  stays rose italic instead of flattening into body copy.
- Below 430px the brand shrinks and the back link tightens so the two no longer
  meet edge to edge.

## Batch plan

1. ✅ Motion foundation (tokens, `Reveal`, `useInView`, `useReducedMotion`,
   overlay transitions).
2. ✅ Landing page: fairy lights polish, cinematic hero, particles, ribbon,
   typography reveals, scroll reveals.
3. ✅ Service discovery interactions, plus the auth shell decoration.
4. ⏳ Customer event creation, timeline, proposals, submission success.
5. ⏳ Manager Kanban, assignment and quotation feedback.
6. ⏳ Provider feedback and Capacitor splash/navigation/onboarding.
7. ⏳ Cross-device, reduced-motion, performance and regression testing.
