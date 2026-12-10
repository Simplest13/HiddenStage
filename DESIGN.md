# HiddenStage Design Reference

## Brand identity

HiddenStage should feel magical during discovery, effortless during planning,
professional during management, and reliable when a commercial decision is
made. The product uses the official logo assets; no replacement logo may be
generated or substituted.

## Base palette

- Blush Pink `#F5A6C8`
- Rose Pink `#E879A9`
- Coral Pink `#FF6F91`
- Soft Blush `#F5D6DF`
- Lavender `#D9B5F5`
- Champagne Gold `#F4C978`
- Warm White `#FFF8FA`
- Deep Plum `#241923`
- Charcoal Plum `#342A35`
- Soft Grey `#E9E0E8`

Semantic interface roles are defined in
`hiddenstage-frontend/src/shared/ui/design-tokens.css`. Semantic status colors
must remain recognizable in every appearance and vibe; decorative palette
values are not automatically valid text colors.

## Typography and rhythm

The existing system sans stack remains the operational UI face, with the
existing editorial display fallback retained for expressive headings. Spacing
uses a 4px rhythm. Shared geometry includes controlled radii, restrained
shadows, consistent page gutters, touch-sized controls, and visible
focus-visible indicators.

## Shared patterns

Use the shared primitives in `hiddenstage-frontend/src/shared/ui/`: buttons,
form controls, cards, badges, avatars, overlays, tabs, breadcrumbs, feedback
states, loading states, status badges, page headers, section headers, and the
icon system. Prefer composition over screen-specific reimplementation.

## Appearance and vibe inheritance

Light and dark are user appearance preferences and are independent from market
and event experience. The Vibe Engine resolves base tokens, a parent market
visual configuration, an event-specific corporate experience, the selected
appearance, and accessibility preferences. Event experience tokens are scoped
to the event surface; leaving an event restores neutral corporate platform
styling without changing persisted appearance.

Only CORPORATE is publicly active. SHAADI, CELEBRATION, FESTIVAL, CULTURAL,
and CAMPUS are internal visual configurations only. Corporate experiences are
resolved from backend `EventCategory.experience_key`; the frontend does not
duplicate the 30-category mapping.

## Accessibility and motion

Target WCAG 2.2 AA through keyboard access, labels, readable contrast, visible
focus, status text that does not rely on color alone, accessible dialogs and
touch targets. Reduced-motion preferences simplify or remove decorative motion.
Operational screens remain neutral, scanable, and calm; decorative effects
belong on discovery and event-introduction surfaces, not quotation or
financial workflows.
