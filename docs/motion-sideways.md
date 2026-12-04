# Sideways flight and section pan

Two forms of the sphere flight ([Page transitions](motion-transitions.md)) pull
back, pan and push in. The places they connect are set out in
[ADR 035](adr/035-page-places-decide-the-flight.md).

The sideways flight serves the supplementary pages, in the order About, CV,
Contact, Privacy, Developers, listed as `SUPPLEMENTARY_PATHS` in
`src/features/home/runtime/flight.ts`:

- Between two of them it flies **right** to a later page in the order and
  **left** to an earlier one.
- Any other page to one of them flies **right**, whatever the link, on browser
  Back or Forward too.
- One of them to any other page, the homepage, a section page or a post, flies
  **left**.

Pages without the client router, such as 404 and 500, load in full and never fly
(`Layout.astro` renders the router only on prerendered pages, per
[ADR 031](adr/031-csp-hashes-inline-scripts-per-build-and-response.md)).

The section pan joins two sections at any level, such as Blog to Photography or
a post to Music. `panRoute` pans straight across the ring of section spheres,
from where the origin's section sits on the ring towards the destination's.

## Path

`sidewaysRoute` places the destination's sphere beside the origin's, at the same
depth. The sideways flight lasts 1400ms in three overlapping phases. The pan and push in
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
([Flight card](motion-flight-card.md)), not the window.

The section pan runs the same three phases scaled to 900ms, and its destination
sphere starts just off-screen in the pan's direction rather than to the right.

In both, content stays ahead of the eye throughout, so neither page fades. Cards draw above the whole backdrop, so a sphere's front wires pass
behind its content.

## Fog

The sphere driver thins the centre of the backdrop to 30%, where the pulled-back
sphere sits, by fading each canvas through a radial gradient after it draws.
In both forms, `frameAt` returns the fog on the camera's pull-back curve: it clears to 100% over
the pull-back on a cubic ease-out and returns to 30% over the push in on a cubic
ease-in-out, on the cards' clock.

## Entrances

A sideways flight in either direction, including one left to the homepage,
and a section pan set `data-motion="revisit"` on the incoming document, so its page-load
entrances and the `/developers` typewriter are finished before its card shows;
scroll reveals still play. The visit is recorded as usual, and the motion
control offers reset, which replays the entrance without a flight. A navigation
that cannot fly, by the gates in [Page transitions](motion-transitions.md),
keeps its entrance. If `ready` rejects, the flight removes only a `revisit` it
introduced itself. Before the swap the entrance plays in full. After the swap
the CSS entrances play, but the homepage's titles are settled readable (no glyph
resolve), and if the page scripts have already run, the `/developers` typewriter
doesn't type and the motion control stays on reset.
