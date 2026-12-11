# Page transitions and the sphere flight

The theme sweep (`html[data-theme-sweep]`), the root fade
(`html[data-astro-transition]`) and the sphere flight (`html[data-flight]`) are
each scoped to their own attribute on `<html>`, so none inherits another's
animation. The router and root fade are in
[ADR 027](adr/027-client-router-keeps-the-music-playing.md); none is an
entrance ([motion control](motion.md#the-motion-control)). The tuning behind
the flight is commented in `src/features/home/runtime/` and the `data-flight`
rules in `global.css`.

## Sphere flight

- A flight flies the difference between the two pages' fixed places, whatever
  the link, so every journey lands where its pages sit and Back reverses it.
  Pages at the same place, or with none, keep the root fade.
- Pages without the client router (404, 500) never fly: the router renders only
  on prerendered pages
  ([ADR 031](adr/031-csp-hashes-inline-scripts-per-build-and-response.md)).
- `<main>` is the `flight-card` snapshot. The sphere, header, footer and page
  scrollbar are named snapshots only during a flight.
- The cards and the sphere both read the flight session's clock; anything new
  that moves with a flight steps from it, not from a free-running animation.
- Every `data-flight` rule sits inside `prefers-reduced-motion: no-preference`.
- An interrupting navigation skips the flight's view transition first.

## Entrances

A flight brings a first visit in as an empty card and plays its entrance on
landing: `html[data-flight]` pauses the CSS entrances on their first keyframe,
and scripted ones count their delays from landing through `gateEntrance`. The
fold is measured before landing: the router fires `astro:page-load` after the
swap while the entrances are still paused. A revisit stays a revisit; a skip in
flight finishes everything and silences the held entrance sounds. A navigation
that cannot fly, or whose `ready` rejects, lands at once and plays the entrance
in place.
