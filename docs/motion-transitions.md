# Page transitions

Three view transitions share `src/styles/global.css`. Each is scoped to its own
attribute on `<html>`, so none inherits another's animation.

| Transition    | Scoped to                     | Runs on                                                              | Motion                                         |
| ------------- | ----------------------------- | -------------------------------------------------------------------- | ---------------------------------------------- |
| Theme sweep   | `html[data-theme-sweep]`      | `toggleTheme`                                                        | `clip-path` wipe, 150ms                        |
| Root fade     | `html[data-astro-transition]` | every router navigation                                              | the browser crossfade, shortened to 150ms      |
| Sphere flight | `html[data-flight]`           | homepage title clicks, any page to home, any page to a sideways page | camera flight between spheres, 900ms or 1400ms |

See [ADR 010](adr/010-theme-transitions-via-view-transitions.md) for the sweep,
[ADR 027](adr/027-client-router-keeps-the-music-playing.md) for the router and
the root fade, and [ADR 011](adr/011-motion-timing-budget.md) for the
flight's timing exemption.

## Sphere flight

Each section has a section sphere, placed by `flight-path.ts` on an
upright circle of radius 3.4, 14 units ahead of the homepage's sphere (radius
1): Blog at the top, the rest clockwise in `sectionPaths` order
(`src/lib/site-nav.ts`). `flightRoute` in `src/features/home/runtime/flight.ts`
picks the route from where the navigation starts and ends:

- A homepage title (`[data-title]`) opening its section flies **forward** into
  that section's sphere.
- Any navigation from another page to the homepage, including browser Back,
  except from a sideways page, flies **back** along the reverse path: from the
  section's sphere for a section page or its subpages (`/posts/*` counts as
  Blog), from straight ahead for any other page.
- `/about`, `/contact`, `/privacy` and `/developers` fly **right** on arrival and
  **left** to the homepage ([Sideways flight](motion-sideways.md)).
- Everything else, including a header link from the homepage to a section,
  keeps the root fade.

Forward and back, over 900ms, on a cubic curve that is already moving at the
first frame (`LAUNCH_SPEED`) and eases out, the camera's sideways offset runs ahead of its depth, so it curves out and then flies in
head-on, passing the homepage's content and sphere until the eye rests inside
the destination sphere.

While the flight runs, `<main>` is the `flight-card` snapshot. `cardKeyframes`
samples the path into Web Animations on the old and new card, which scale and
move each card with its sphere's perspective, its content plane at the sphere
centre's depth. The focal length follows the viewport's larger side, as the
sphere is drawn. On forward and back flights, each page's sphere and content
share one opacity curve:

- The homepage fades out as its content nears the eye, and going back fades in
  as it comes back in front.
- A section fades in once the eye has left the homepage's sphere; going back it
  fades out as it recedes, gone when the eye re-enters the homepage's sphere.
- Content can show only in front of the eye, so each forward or back flight
  leaves an empty gap of 60–85ms: about 75–160ms into a flight forward,
  700–785ms into one back.

The persisted sphere backdrop (`site-sphere`) is drawn live below the card. Its
`[data-sphere-leaving]` layer holds the current page's sphere and
`[data-sphere-arriving]` the destination, drawn only during a flight, when the
sphere driver reads `flightFrame()` and redraws both every frame. The header
(`site-header`), footer (`site-footer`) and page scrollbar (`site-scrollbar`)
are named too, shown at once and drawn above the card, so the chrome stays
still. `--flight-old-top` and `--flight-new-top` keep each card's vertical
placement and centre the scaling on the viewport whatever the scroll position.
They also place the `clip-path` that crops each card to the viewport, so a tall
page flies as one screen rather than its full height.
The duration is an [ADR 011](adr/011-motion-timing-budget.md) exemption.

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
