# Sideways flight and section pan

Two forms of the sphere flight pull back, pan past the spheres in between and
push in; the places they
connect are listed in [Page transitions](motion-transitions.md).

The sideways flight serves the supplementary pages, which sit in a row through
the homepage: CV one step to its left; About, Contact, Privacy and Developers
one to four steps to its right (`SUPPLEMENTARY_SLOTS` in
`src/features/home/runtime/flight.ts`). It also joins
any two pages that are neither a page and its direct ancestor nor two sections,
such as a post to Developers. Its direction, **right** or **left**, follows
where the destination sits, on browser Back or Forward too.

Pages without the client router, such as 404 and 500, load in full and never fly
(`Layout.astro` renders the router only on prerendered pages, per
[ADR 031](adr/031-csp-hashes-inline-scripts-per-build-and-response.md)).

The section pan joins two sections at any level, such as Blog to Photography or
a post to Music, and crosses the ring to where the destination's section sphere
actually sits: a ring neighbour is 3.4 sphere radii away.

## Path

`lateralRoute` (`flight-path.ts`) threads one centripetal Catmull-Rom curve
through the camera's stops: out of the origin's sphere to a pulled-back view of
it, past the same pulled-back view of each sphere in between, to the
destination's, then into its sphere to the resting view. At each pulled-back
stop the sphere's radius is 85% of half the sphere canvas's shorter side, so
each sphere slides past centred in front of the eye rather than through it.

Blog to About passes the homepage's sphere and turns right there; Blog to CV
turns left; Blog to Developers also runs along the row past About, Contact and
Privacy. About to CV runs straight through the homepage's sphere. The row spacing starts the next
supplementary page just off-screen. Both follow the canvas `sphereBounds`
measures at launch ([Flight card](motion-flight-card.md)), not the window. The
curve's speed and its jostle are in
[Flight route and timing](motion-flight-route.md).

In both, a page fades only while its content is behind or close to the eye, as when
a post to Developers starts with Developers behind the camera; otherwise neither fades. Cards draw above the whole backdrop, so a sphere's front wires pass
behind its content.

## Fog

The sphere driver thins the centre of the backdrop to 30%, where the pulled-back
sphere sits, by fading each canvas through a radial gradient after it draws.
In both forms, `frameAt` returns the fog on the camera's pull-back: it clears to
100% as the camera leaves the origin's sphere, stays clear past the spheres in
between and returns to 30% as it pushes into the destination's, on the cards'
clock.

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
