# Page transitions

Three view transitions share `src/styles/global.css`. Each is scoped to its own
attribute on `<html>`, so none inherits another's animation.

| Transition    | Scoped to                     | Runs on                                              | Motion                                         |
| ------------- | ----------------------------- | ---------------------------------------------------- | ---------------------------------------------- |
| Theme sweep   | `html[data-theme-sweep]`      | `toggleTheme`                                        | `clip-path` wipe, 150ms                        |
| Root fade     | `html[data-astro-transition]` | every router navigation                              | the browser crossfade, shortened to 150ms      |
| Sphere flight | `html[data-flight]`           | a navigation whose two places have a route (ADR 035) | camera flight between spheres, 900ms or 1400ms |

See [ADR 010](adr/010-theme-transitions-via-view-transitions.md) for the sweep,
[ADR 027](adr/027-client-router-keeps-the-music-playing.md) for the router and
the root fade, and [ADR 011](adr/011-motion-timing-budget.md) for the
flight's timing exemption.

## Sphere flight

Each section has a section sphere, placed by `flight-path.ts` on an
upright circle of radius 3.4, 14 units ahead of the homepage's sphere (radius
1): Blog at the top, the rest clockwise in `sectionPaths` order
(`src/lib/site-nav.ts`). `flightRoute` in `src/features/home/runtime/flight.ts`
picks the route from the places of the two pages alone, whatever the link
([ADR 035](adr/035-page-places-decide-the-flight.md)). Section pages and views
sit on their section's sphere, posts one sphere deeper ahead of Blog's, and
supplementary pages to the right of every other page. In order:

- To, from or between supplementary pages: a **sideways** flight, right or left
  ([Sideways flight and section pan](motion-sideways.md)).
- The homepage to a section page, view or post: **forward** into that section's
  sphere (Blog's for a post). The reverse flies **back** from it; any other page
  flies back to the homepage from straight ahead.
- Within a section, to or from a post: forward or back through the sphere
  straight ahead. Between pages at the same level, such as two tags: root fade.
- Between two sections, at any level: a **section pan** across the ring.
- Everything else keeps the root fade.

Forward and back run 900ms, on a cubic curve that is already moving at the
first frame (`LAUNCH_SPEED`) and eases out. Below, the shallower page is
the homepage, or the section page or view when a post is the deeper one. The camera's
sideways offset runs ahead of its depth, so it curves out and then flies in
head-on, passing the shallower page's content and sphere until the eye rests inside
the destination sphere.

While the flight runs, `<main>` is the `flight-card` snapshot, moved with its
sphere's perspective ([Flight card](motion-flight-card.md)). On forward and back
flights, each page's sphere and content share one opacity curve:

- The shallower page fades out as its content nears the eye, and going back fades
  in as it comes back in front.
- The deeper page fades in once the eye has left the shallower page's sphere; going
  back it fades out as it recedes, gone when the eye re-enters that sphere.
- Content can show only in front of the eye, so each forward or back flight
  leaves an empty gap of 60–85ms: about 75–160ms into a flight forward,
  700–785ms into one back.

The persisted sphere backdrop (`site-sphere`) is drawn live below the card. The
sphere driver draws the current page's sphere on its canvases; during a flight
it reads `flightFrame()` and redraws that sphere and the destination's every
frame, drawing its lines as strands
([ADR 034](adr/034-sphere-lines-draw-as-strands.md)). The header
(`site-header`), footer (`site-footer`) and page scrollbar (`site-scrollbar`)
are named too, shown at once and drawn above the card, so the chrome stays
still. The duration is an [ADR 011](adr/011-motion-timing-budget.md) exemption.

## Gates

- `prefers-reduced-motion: reduce`: `flightRoute` declines, and every
  `data-flight` rule sits inside `no-preference`, so the existing reduced-motion
  rule for the root fade applies.
- No native view transition: without the API, Astro's fallback swap runs with no
  animation; when the router simulates one after the browser's own visual
  transition, such as a swipe back, the flight lands at once.
- A navigation that interrupts a flight skips its view transition first.
- `data-motion` does not gate any of the three: they are transitions, not
  entrances ([Reduced motion and the motion control](motion-control.md)).
