# Page transitions

The theme sweep (`html[data-theme-sweep]`), the root fade
(`html[data-astro-transition]`) and the sphere flight (`html[data-flight]`) are
each scoped to their own attribute on `<html>`, so none inherits another's
animation. See [ADR 010](adr/010-theme-transitions-via-view-transitions.md) for
the sweep, [ADR 027](adr/027-client-router-keeps-the-music-playing.md) for the
router and root fade, and [ADR 011](adr/011-motion-timing-budget.md) for the
flight's timing exemption. None is gated by `data-motion`: they are
transitions, not entrances.

## Sphere flight

- A flight flies the difference between the two pages' fixed places, whatever
  the link, so every journey lands where its pages sit and Back reverses it. Two
  pages at the same place, such as two tags, and any page with no place keep the
  root fade.
- Pages without the client router, such as 404 and 500, load in full and never
  fly: `Layout.astro` renders the router only on prerendered pages, per
  [ADR 031](adr/031-csp-hashes-inline-scripts-per-build-and-response.md).
- Forward and back: the camera's sideways offset runs ahead of its depth, so it
  curves out and then flies in head-on. Content can show only in front of the
  eye, so each leaves a short empty gap, near the start forward and near the
  end back.
- Sideways and section pan: at each pulled-back stop the sphere fills 85% of
  half the canvas's shorter side, so each sphere slides past centred in front of
  the eye rather than through it. The row spacing starts the next supplementary
  page just off-screen.
- On a sideways run, every sphere fades with its distance from the eye: a
  passing one between 2 and 4 eye distances, the two pages' between 2.5 and
  4.5, beyond the farthest a move to the next sphere reaches (2.4), so a
  neighbour stays whole and a long run loses its start early.
- Cards draw above the whole backdrop, so a sphere's front wires pass behind
  its content. The header, footer and page scrollbar are named view-transition
  snapshots, shown at once and drawn above the card, so the chrome stays still.

## Gates

- Reduced motion: `flightRoute` declines, and every `data-flight` rule sits
  inside `no-preference`, so the existing reduced-motion rule for the root fade
  applies.
- Without the View Transition API, Astro's fallback swap runs with no animation.
  When the router simulates a transition after the browser's own (such as a
  swipe back), the flight lands at once.
- A navigation that interrupts a flight skips its view transition first.

## Entrances

Every sphere flight brings a page on its first visit in the tab as an empty card
and plays its entrance once it lands. While `html[data-flight]` is present,
`global.css` pauses the page-load entrances on their first keyframe; landing
removes the attribute and they run from the start. The scripted parts (the
`/developers` and `/projects` typewriter, the homepage glyph resolve and
fragment loop, and the scroll reveals) count their delays from the landing
through `gateEntrance` in `src/lib/client/entrance.ts`; the fold is measured
before landing ([The fold](motion-reveal.md#the-fold)). A revisit still shows
its content at once, and a skip during the flight finishes everything and
silences the held entrance sounds. A navigation that cannot
fly, or a flight whose `ready` rejects, lands at once and plays the entrance in
place.
