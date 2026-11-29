# Page transitions

Three view transitions share `src/styles/global.css`. Each is scoped to its own
attribute on `<html>`, so none inherits another's animation.

| Transition   | Scoped to                            | Runs on                                | Motion                                    |
| ------------ | ------------------------------------ | -------------------------------------- | ----------------------------------------- |
| Theme sweep  | `html[data-theme-sweep]`             | `toggleTheme`                          | `clip-path` wipe, 150ms                   |
| Root fade    | `html[data-astro-transition]`        | every router navigation                | the browser crossfade, shortened to 150ms |
| Rolodex turn | `html[data-rolodex="forward\|back"]` | homepage title clicks, section to home | `rotateY` card swing, 450ms               |

See [ADR 010](adr/010-theme-transitions-via-view-transitions.md) for the sweep,
[ADR 027](adr/027-client-router-keeps-the-music-playing.md) for the router and
the root fade, and [ADR 028](adr/028-rolodex-page-turn.md) for the turn.

## Rolodex turn

Each page is a card on a rolodex hinged at the right edge of the screen, its
axle upright. `rolodexTurn` in
`src/lib/rolodex.ts` decides the turn from where the navigation starts and ends:

- A homepage title (`[data-title]`) opening its page spins **forward**: the
  homepage swings away behind and the page swings in from the front.
- Any navigation from another page to the homepage, including browser Back,
  spins **back**: that page swings out towards the viewer and the homepage
  swings up from behind.
- Everything else, including a header link from the homepage to a section,
  keeps the root fade.

While the turn runs, `<main>` is the `rolodex-card` snapshot; the persisted
header (`site-header`) and the footer (`site-footer`) are named too, shown at
once and drawn above the card, so the chrome stays still. The persisted sphere
backdrop (`site-sphere`) is named as well and drawn live below the card, so it
keeps spinning in place while the cards turn. The page scrollbar
(`site-scrollbar`) is drawn above the card with the chrome, so it does not swing. Both cards rotate 75°
about an upright axle on the viewport's right edge, in the plane of the screen
(`transform-origin` x at 100%), so the left edge sweeps while the right stays
put. The card leaving towards the viewer is drawn above the other. `--rolodex-old-top` and
`--rolodex-new-top` keep each card's vertical placement and the perspective
centred on the viewport whatever the scroll position. Each card's `--background`
fill ramps in from transparent to opaque at halfway and back out, so a card
matches its settled page at either end, the two read as solid cards mid-turn,
and the sphere shows in the gap they leave. Each holds full opacity until halfway. The duration is an
[ADR 011](adr/011-motion-timing-budget.md) exemption.

## Gates

- `prefers-reduced-motion: reduce`: `startRolodex` sets no `data-rolodex`, and
  every rolodex rule sits inside `no-preference`, so the existing reduced-motion
  rule for the root fade applies.
- `data-motion` does not gate any of the three: they are transitions, not
  entrances ([Reduced motion and the motion control](motion-control.md)).
- Browsers without the View Transitions API get Astro's fallback swap with no
  animation.
