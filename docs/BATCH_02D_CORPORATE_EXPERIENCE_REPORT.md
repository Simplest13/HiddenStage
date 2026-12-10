# Batch 02D — Corporate experience report

## A. Batch 2C closure

The final regression baseline was captured after all Batch 02D changes:

- Command: `npx vitest run --pool=threads --maxWorkers=1 --reporter=verbose`
- Exit code: `0`
- Result: **12 test files passed, 61 tests passed**.
- Typecheck, build, lint, Capacitor discovery, and `git diff --check` were also
  run after the final code changes.

The local Vite issue was recovered by running Vite directly with
`npx vite --host 127.0.0.1 --port 5173`. The existing shared browser page then
loaded the implementation. The earlier npm argument-forwarding/start-process
path was unreliable; no host security controls were changed.

Application-shell checks remained within Batch 2C scope: public DOM smoke
checks confirmed role-independent public routing, and the existing shell
tests continued to pass. Backend release flags and route guards remain the
authority for disabled messaging, connections, future markets, and execution.

`PRODUCT.md` now documents customer-manager connection requests, future
limited pre-acceptance communication without an invented quota, event-specific
clarification threads and notifications, mutual contact privacy, the initial
single-representative model with future organization extensibility, future
completion acknowledgement/issues, and the exact three-stage commercial
roadmap.

## B. Public website architecture

Existing public routes remain functional: `/`, `/services`, service-category
routes, `/providers`, provider detail routes, `/how-it-works`,
`/for-professionals`, `/about`, `/contact`, `/help`, and draft legal routes.

Added public routes:

- `/experiences` — shared corporate experience index.
- `/experiences/:experienceKey` — shared experience detail template.

Public navigation now points to Corporate Experiences, Services, How It Works,
For Companies, For Partners, Sign In, and authorized enquiry paths. The old
public My Networks link was removed from the marketing header.

### CTA destination matrix

| CTA | Destination | Release behavior |
|---|---|---|
| Plan a Corporate Event | `/app/events/new` | Existing authentication/onboarding guards apply |
| Become an Event Partner | `/for-professionals` | Existing partner information/registration path |
| Discuss your corporate event | `/app/events/new` | Existing guards apply |
| Discuss the pilot | `/contact` | Existing preview contact validation; does not send |
| Explore experience | `/experiences/:experienceKey` | Corporate registry only |
| Explore supported services | `/services` | Existing catalogue route and release filtering |

No marketing route grants permissions or activates future markets.

## C. Landing implementation

The public home now communicates:

1. Bengaluru corporate pilot hero with primary and partner CTAs.
2. Six corporate experiences.
3. Procurement fragmentation and scope-comparison problems.
4. Three-step manual pilot process.
5. Release-aware service capabilities.
6. Company and event-partner propositions.
7. Bengaluru pilot details with intended commitment distinguished from proven
   historical performance.
8. Accessible FAQ covering payments, markets, requirements, partners, and
   proposals.
9. Final corporate and partner CTAs.

The official existing HiddenStage logo remains in `PublicLayout`. Existing
brand tokens, shared primitives, `Reveal`, `FairyLights`, `HeroParticles`,
`Ribbon`, and the Adaptive Vibe Engine were reused. No new design-system
foundation or authentication/dashboard redesign was introduced.

## D. Corporate experiences

Six configurations are presented from the existing Vibe Engine registry:

- Executive
- Brand Activation
- Gala
- Expo
- Connect
- Innovation

`CorporateExperienceCard.tsx` is shared by the landing page and experience
index. `CorporateExperiencePage.tsx` is a shared detail template rather than
six independent implementations. The detail page loads corporate event
categories from `eventsApi.eventCategories('CORPORATE')`, filters by backend
`experience_key`, and safely explains unavailable catalogue data. Unknown
experience keys fall back to the index; inactive keys are not activated by URL
parameters.

## E. Motion system

Existing motion infrastructure was reused:

- `Reveal` with IntersectionObserver and once-only behavior.
- Existing motion duration/easing tokens.
- Existing SVG fairy-light system in the hero.
- Existing restrained particle layer in the hero.
- Existing Vibe Engine motion tokens and scoped decorative styles.

Decorative motion is confined to the public experience surface. Content remains
available without JavaScript or with reduced motion. Browser verification with
`prefers-reduced-motion: reduce` confirmed the hero remained visible, particles
were `display: none`, and reveal opacity was `1`.

No new animation dependency was introduced.

## F. Assets

Existing local assets were reused, including corporate stage, brand activation,
gala, decor, lighting, and category imagery. No remote or scraped imagery,
fake logos, testimonials, statistics, or fabricated customer evidence was
added. Existing assets are illustrative and are labelled as such where the
public copy makes that distinction.

The primary hero uses an existing local event asset. Below-the-fold images keep
lazy loading and explicit alternative-text behavior. Decorative imagery uses
empty alternative text and is hidden from assistive technology.

## G. Responsive validation

Browser DOM checks were run at widths **320, 360, 390, 430, 768, 1024, 1280,
1440, and 1920 px**. At each width:

- Hero heading was visible.
- Primary CTA was visible.
- No unintended horizontal overflow was observed.
- The responsive mobile menu opened with `aria-expanded="true"` and exposed
  the public navigation.

At 390 px, `scrollWidth` remained equal to the effective viewport width. Safe
area and responsive shell rules from Batch 2C remain in place. The 1280 px
browser check confirmed light-to-dark appearance switching while the hero
remained visible.

The screenshot tool returned no image payload in this environment, so no
binary screenshot is claimed as evidence. DOM and computed-style checks are
reported instead.

## H. Accessibility and SEO

- Semantic `main`, `header`, `nav`, `section`, `ol`, `details`, and `footer`
  structures are used.
- Mobile navigation retains an accessible open/close button.
- Experience cards are keyboard-focusable links.
- FAQ uses native accessible `details`/`summary` controls.
- Decorative SVGs and particles are `aria-hidden` and pointer-transparent.
- Existing focus styles and reduced-motion rules remain active.
- The document title, description, canonical URL, Open Graph title,
  description, type, and approved local image were updated in `index.html`.

No full WCAG 2.2 AA certification is claimed. Automated accessibility tooling
and Lighthouse were not available in the current browser tool surface.

## I. Performance

Batch 2B reference:

- Main index: 310.49 kB minified / 93.16 kB gzip.
- Separate icon chunk: 230.42 kB minified / 32.43 kB gzip.

Final Batch 02D build:

- Main index: **521.87 kB minified / 119.90 kB gzip**.
- Public pages chunk: 105.42 kB minified / 24.46 kB gzip.
- Corporate experience detail chunk: 4.43 kB minified / 1.47 kB gzip.
- Corporate experience card chunk: 7.59 kB minified / 3.06 kB gzip.
- Main CSS: 63.45 kB minified / 12.79 kB gzip.

The build reports a chunk above 500 kB. The prior icon payload is repartitioned
into the current entry output, so this is not presented as a guaranteed
initial-payload improvement. No dependency was added. Lighthouse, LCP, INP,
CLS, and real-user field measurements were not captured.

## J. Regression results

- Full Vitest: **12 files / 61 tests / exit 0**.
- Focused public and route tests: **2 files / 20 tests / exit 0**.
- Typecheck: PASS.
- Lint: PASS with existing repository warnings; no errors.
- Build: PASS.
- Capacitor: PASS; `@capacitor/app@8.1.2` detected for Android and iOS.
- `git diff --check`: PASS; only existing LF/CRLF normalization warnings.
- Browser DOM checks: PASS for requested viewport widths, navigation menu,
  light/dark appearance, reduced motion, hero visibility, and overflow.
- Binary screenshots: unavailable from the current screenshot tool payload.

## K. Final handoff

Created:

- `hiddenstage-frontend/src/features/public/CorporateExperienceCard.tsx`
- `hiddenstage-frontend/src/features/public/CorporateExperiencePage.tsx`
- `hiddenstage-frontend/src/features/public/corporateExperienceData.ts`
- `hiddenstage-frontend/src/features/public/corporate-experience.css`
- `docs/BATCH_02D_CORPORATE_EXPERIENCE_REPORT.md`

Modified:

- `hiddenstage-frontend/src/features/public/LandingPage.tsx`
- `hiddenstage-frontend/src/features/public/PublicPages.tsx`
- `hiddenstage-frontend/src/features/public/public-pages.test.tsx`
- `hiddenstage-frontend/src/features/public/landing.css`
- `hiddenstage-frontend/src/layouts/PublicLayout.tsx`
- `hiddenstage-frontend/src/app/router/router.tsx`
- `hiddenstage-frontend/src/app/routes/routePaths.ts`
- `hiddenstage-frontend/index.html`
- `PRODUCT.md`

Remaining blockers are the existing draft legal content, preview-only contact
form behavior, unavailable Lighthouse/screenshot payload, and the build's
existing icon-heavy entry chunk. Commercial readiness remains limited to the
controlled Bengaluru corporate pilot. Customer-manager connections, messaging,
payments, escrow, future markets, public worker/talent marketplace, and
advanced execution remain disabled.

Batch 3 prerequisites are explicit approval, completed pilot evidence, release
policy review, privacy/security review for communication workflows, and a
separate approved scope. No Batch 3 work was started.
