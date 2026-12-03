# Sideways flight

The sphere flight ([Page transitions](motion-transitions.md)) to and from
`/about`, `/contact`, `/privacy` and `/developers`, listed as `SIDEWAYS_PATHS` in
`src/features/home/runtime/flight.ts`.

- Any navigation from another page to one of the four flies **right**, whatever
  the link, between the four and on browser Back or Forward too. Pages without
  the client router, such as 404 and 500, load in full and never fly
  (`Layout.astro` renders the router only on prerendered pages, per
  [ADR 031](adr/031-csp-hashes-inline-scripts-per-build-and-response.md)).
- A navigation from one of the four to the homepage flies **left**, the mirror.
- From one of the four to anything else keeps the root fade.

## Path

`sidewaysRoute` places the destination's sphere beside the origin's, at the same
depth. The flight lasts 1400ms in three overlapping phases. The pan and push in
ease in and out on a cubic curve; the pull-back has no ease-in and eases out, so
the cards move visibly from the first frames:

| Phase     | Time        | Camera                                             |
| --------- | ----------- | -------------------------------------------------- |
| Pull back | 0–400ms     | out of the origin's sphere until all of it shows   |
| Pan       | 200–1200ms  | sideways to the destination's sphere               |
| Push in   | 1000–1400ms | into the destination's sphere, to its resting view |

The pull-back distance makes the sphere's radius 85% of half the sphere canvas's
shorter side, and the spacing starts the destination's sphere just off-screen, so
both follow the canvas `sphereBounds` measures at launch
([Flight card](motion-flight-card.md)), not the window. Content stays ahead of
the eye throughout, so neither
page fades. Cards draw above the whole backdrop, so a sphere's front wires pass
behind its content.

## Fog

The sphere driver thins the centre of the backdrop to 30%, where the pulled-back
sphere sits, by fading each canvas through a radial gradient after it draws.
`frameAt` returns the fog on the camera's pull-back curve: it clears to 100% over
the pull-back on a cubic ease-out and returns to 30% over the push in on a cubic
ease-in-out, on the cards' clock.

## Entrances

A flight in either direction, including arriving at the homepage by a flight
left, sets `data-motion="revisit"` on the incoming document, so its page-load
entrances and the `/developers` typewriter are finished before its card shows;
scroll reveals still play. The visit is recorded as usual, and the motion
control offers reset, which replays the entrance without a flight. A navigation
that cannot fly, by the gates in [Page transitions](motion-transitions.md),
keeps its entrance. If `ready` rejects, the flight removes only a `revisit` it
introduced itself. Before the swap the entrance plays in full. After the swap
the CSS entrances play, but the homepage's titles are settled readable (no glyph
resolve), and if the page scripts have already run, the `/developers` typewriter
doesn't type and the motion control stays on reset.
