# Sideways flight and section pan

Two forms of the sphere flight pull back, pan and push in; the places they
connect are listed in [Page transitions](motion-transitions.md).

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

The section pan runs the same three phases over the same 1400ms, and its destination
sphere starts four times the just-off-screen distance away in the pan's direction rather
than to the right, so the camera crosses open space between the two sections.

In both, content stays ahead of the eye throughout, so neither page fades. Cards draw above the whole backdrop, so a sphere's front wires pass
behind its content.

## Fog

The sphere driver thins the centre of the backdrop to 30%, where the pulled-back
sphere sits, by fading each canvas through a radial gradient after it draws.
In both forms, `frameAt` returns the fog on the camera's pull-back curve: it clears to 100% over
the pull-back on a cubic ease-out and returns to 30% over the push in on a cubic
ease-in-out, on the cards' clock.

## Entrances

Every sphere flight, in any direction or form, brings a page on its first visit
in the tab as an empty card and plays its entrance once it lands. While
`html[data-flight]` is present, `global.css` pauses the page-load entrances on
their first keyframe, so the card flies in with its content hidden; landing
removes the attribute and they run from the start. The scripted parts count
their delays from the landing through `afterFlight` (`src/lib/page-lifecycle.ts`):
the `/developers` typewriter, the homepage's glyph resolve and fragment loop,
and the scroll reveals, which start observing only then; the fold is measured
before landing ([The fold](motion-reveal.md#the-fold)). A revisit keeps
`data-motion="revisit"` from the visit history and shows its content at once. A
skip during the flight finishes everything, as on any load. A navigation that
cannot fly, by the gates in [Page transitions](motion-transitions.md), or a
flight whose `ready` rejects, lands at once and plays the entrance in place.
