# Page transitions and the sphere flight

The theme sweep (`html[data-theme-sweep]`), the root fade
(`html[data-astro-transition]`) and the sphere flight (`html[data-flight]`) are
each scoped to their own attribute on `<html>`, so none inherits another's
animation. The router and root fade are in
[ADR 027](adr/027-client-router-keeps-the-music-playing.md); none is an
entrance ([motion control](motion-control.md)).

## Theme sweep

The theme changes inside `document.startViewTransition`, and the new snapshot is
revealed with a `clip-path` wipe, so one mechanism sweeps both backgrounds and
text. Transitioning the tokens as `@property` was rejected: it fades rather than
sweeps and needs every token registered. The page is rasterised for the sweep,
so video, parallax and looping icons freeze for it.

## Sphere flight

- A flight flies the difference between the two pages' fixed places, whatever
  the link, so every journey lands where its pages sit and Back reverses it.
  Pages at the same place, or with none, keep the root fade.
- Pages without the client router (404, 500) never fly: the router renders only
  on prerendered pages
  ([ADR 031](adr/031-csp-hashes-inline-scripts-per-build-and-response.md)).
- Forward and back, the sideways offset runs ahead of depth, so the camera
  curves out and flies in head-on. Content shows only in front of the eye, so
  each leaves a short empty gap.
- Sideways, each sphere slides past centred in front of the eye rather than
  through it. Spheres fade with distance from the eye, starting beyond the
  farthest a one-step move reaches, so a neighbour stays whole.
- Cards draw above the backdrop, so a sphere's front wires pass behind content.
  The header, footer and page scrollbar are named snapshots drawn above the
  card, so the chrome stays still.

## Timing

A flight moves at one speed along a perceptual length, after van Wijk and Nuij's
smooth zoom: depth counts as the log of the eye-distance ratio, a pan in widths
of the canvas's longer side.

- Without `PAN_WEIGHT`, the homepage to a section and to About come out the same
  length, and the second would lose its pan.
- A run's pan grows sublinearly with its steps, so longer runs cruise faster.
- The duration cap lets Blog to About keep its homepage corner's braking; a
  capped route speeds up evenly, so the corner keeps its depth.
- Sideways flights launch above rest, so cards move in the first frames, and
  brake at each sphere in proportion to how sharply the path turns. Speed and
  its slope stay continuous across waypoints, so the camera never jerks.
- The jostle is seeded from the two paths, so a route always shakes the same
  way. It scales with speed as a share of cruise and with `sin(πt)`, so it calms
  at corners and is zero at both ends. Cards and spheres read one camera, so
  they shake together.

## Flight card

`<main>` is the `flight-card` snapshot.

- `sphereBounds` measures the sphere's canvas, not the viewport: mobile `vh`
  assumes the toolbar hidden, so `50vh` sits below the sphere's centre whenever
  it shows. The `clip-path` crops each card to the canvas, so a tall page flies
  as one screen.
- The sphere redraws on the main thread, but a running Web Animation plays on
  the compositor, so on a busy phone the card would glide on while the sphere
  skipped frames. The cards are paused on creation and stepped each frame to the
  flight session's clock, which the sphere driver also reads.
- The session holds one flight and refuses steps from any other, so a stale
  navigation's swap, `ready` or landing does nothing. An abandoned flight (newer
  navigation, aborted signal, no native view transition, `ready` rejected)
  clears its attribute and styles.

## Gates

- Reduced motion: `flightRoute` declines, and every `data-flight` rule sits
  inside `no-preference`.
- Without the View Transition API the fallback swap is unanimated. A
  router-simulated transition after the browser's own (a swipe back) lands at
  once; an interrupting navigation skips the flight's view transition first.

## Entrances

A flight brings a first visit in as an empty card and plays its entrance on
landing: `html[data-flight]` pauses the CSS entrances on their first keyframe,
and scripted ones count their delays from landing through `gateEntrance`. The
fold is measured before landing ([the fold](motion-reveal.md#the-fold)). A
revisit stays a revisit; a skip in flight finishes everything and silences the
held entrance sounds. A navigation that cannot fly, or whose `ready` rejects,
lands at once and plays the entrance in place.
