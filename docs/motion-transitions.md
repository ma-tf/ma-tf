# Page transitions

Three view transitions share `src/styles/global.css`. Each is scoped to its own
attribute on `<html>`, so none inherits another's animation.

| Transition    | Scoped to                     | Runs on                               | Motion                                    |
| ------------- | ----------------------------- | ------------------------------------- | ----------------------------------------- |
| Theme sweep   | `html[data-theme-sweep]`      | `toggleTheme`                         | `clip-path` wipe, 150ms                   |
| Root fade     | `html[data-astro-transition]` | every router navigation               | the browser crossfade, shortened to 150ms |
| Sphere flight | `html[data-flight]`           | a navigation between two placed pages | camera flight between spheres, 900–2800ms |

See [ADR 010](adr/010-theme-transitions-via-view-transitions.md) for the sweep,
[ADR 027](adr/027-client-router-keeps-the-music-playing.md) for the router and
the root fade, and [ADR 011](adr/011-motion-timing-budget.md) for the
flight's timing exemption.

## Sphere flight

Every placed page has a fixed place in one world (`placeOf` in
`src/lib/page-inventory.ts`, located by `placeCentre` in
`src/features/home/runtime/flight-path.ts`; units are sphere radii):

- The homepage's sphere sits at the origin.
- Each section sphere sits on an upright circle of radius 3.4, 14 ahead: Blog
  at the top, the rest clockwise in the page inventory's section order.
  Section pages and views share their section's sphere;
  posts sit 14 further ahead of Blog's.
- Supplementary pages sit in a row through the homepage at its depth, CV to its
  left and the rest to its right
  ([Sideways flight and section pan](motion-sideways.md)).

`flightRoute` flies the difference between the two pages' places, whatever
the link, so every journey lands where its pages sit and Back reverses it. It
passes the spheres of the pages in between, at a speed set by the route's length
([Flight route and timing](motion-flight-route.md)). Two pages at the same
place, such as two tags, and any page with no place keep the root fade. A
page and its direct ancestor fly **forward** or **back** (the homepage and a
section page, view or post; a section page or view and a post); every other
pair flies **sideways** or, between two sections, by **section pan**.

Forward and back keep one cubic curve that is already moving at the first frame
(`LAUNCH_SPEED`) and eases out. Below, the shallower page is the homepage, or
the section page or view when a post is the deeper one. The camera's sideways
offset runs ahead of its depth, so it curves out and then flies in head-on,
passing the shallower page's content and sphere until the eye rests inside the
destination sphere. The homepage to a post flies through Blog's sphere.

While the flight runs, `<main>` is the `flight-card` snapshot, moved with its
sphere's perspective ([Flight card](motion-flight-card.md)). On forward and back
flights, each page's sphere and content share one opacity curve:

- The shallower page fades out as its content nears the eye, and going back fades
  in as it comes back in front.
- The deeper page fades in once the eye has left the shallower page's sphere; going
  back it fades out as it recedes, gone when the eye re-enters that sphere.
- Content can show only in front of the eye, so each forward or back flight
  leaves a short empty gap, near the start forward and near the end back.

The persisted sphere backdrop (`site-sphere`) is drawn live below the card. The
sphere driver draws the current page's sphere on its canvases; during a flight
it reads `flightFrame()` and redraws that sphere, the destination's and those
passed every frame, drawing its lines as strands
([ADR 034](adr/034-sphere-lines-draw-as-strands.md)). The header
(`site-header`), footer (`site-footer`) and page scrollbar (`site-scrollbar`)
are named too, shown at once and drawn above the card, so the chrome stays
still. The speed and its limits are an [ADR 011](adr/011-motion-timing-budget.md) exemption.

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
