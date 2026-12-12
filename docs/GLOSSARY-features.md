# m4t.tf features

Terms for the chrome, the sphere flight, the photography dialog and the
greeting. The rest of the language is in [GLOSSARY.md](GLOSSARY.md).

## Chrome

**Page scrollbar**:
The overlay rail and steel plate thumb drawn at the right edge on desktop in
place of the native scrollbar, so that it takes no page width.
_Avoid_: custom scrollbar, scroll indicator

**Ring cursor**:
The ring and dot drawn in place of the system cursor on fine pointers, whose
size and fill show whether the pointer is over a control, text or something
disabled.
_Avoid_: custom cursor, cursor follower, mouse follower

**Live cursor**:
Another reader's pointer, drawn on the same page as the ring cursor's dot
without its ring, alike for every reader; the ring cursor is the visitor's own.
_Avoid_: ghost cursor, multiplayer cursor, remote pointer

**Cursor relay**:
The service at `cursors.m4t.tf` that passes each reader's pointer position to
the other readers on the same page, storing none.
_Avoid_: socket server, presence server

**Cursor anchor**:
The element a live cursor's position is measured against, so the cursor lands on
the same element at any width.
_Avoid_: target, landmark

## Sphere flight

**Sphere flight**:
The page transition that flies between two pages' fixed places in one world,
whichever link was used: forward or back, a section pan or a sideways flight.
_Avoid_: zoom, warp, page turn

**Sideways flight**:
The sphere flight to a supplementary page, between two, or from one to any page:
the camera pulls back to show the whole sphere, pans past the spheres in between
to the destination's and pushes in.
_Avoid_: slide, pan transition

**Section pan**:
The sphere flight between two sections: pull back, pan across the ring from one
section sphere to the other, push in.
_Avoid_: slide, swipe

**Row**:
The line of supplementary pages' spheres through the homepage's, one step
apart: CV to its left; About, Contact, Privacy, Developers and the MCP server
page to its right.
_Avoid_: strip, carousel, track

**Place**:
Where a page sits in the world: the homepage's sphere, a step along the row, or a
section sphere, with a section's subpages one sphere deeper than its section page.
A page with no place never flies.
_Avoid_: position, location

**Passage**:
The places a sphere flight passes between two pages' places, and whether it goes
deeper or back, pans across the ring or flies sideways.
_Avoid_: path, itinerary

**Waypoint**:
A sphere a sphere flight passes on its route between the two pages, such as the
homepage's on Blog to About; the route turns, or runs straight on, there.
_Avoid_: stop, node, checkpoint

**Passing sphere**:
A waypoint's sphere as drawn during the flight: no content card, faded in on
approach and out before landing.
_Avoid_: ghost sphere, intermediate page

**Jostle**:
The camera's slight seeded shake during a sphere flight, calm at corners and
still at both ends.
_Avoid_: wobble, camera shake, turbulence

**Flight session**:
The one sphere flight in progress, from its planning to its end: it either
lands, when its view transition finishes, or is abandoned, when it is
interrupted, its navigation aborts or its transition fails.
_Avoid_: flight state, transition manager

## Photography

**Photography dialog**:
The full-screen view that opens one photograph from the Photography section
page's grid, with its title and camera line above it.
_Avoid_: lightbox, modal, viewer

**Bracket aperture**:
The reveal that brings a photograph into the photography dialog: four corner
brackets slide in diagonally to frame it, and the photograph opens from a slit
at its centre, first across, then up and down. Reduced motion shows it whole,
already framed.
_Avoid_: frame reveal, lightbox animation, zoom-in

**Step**:
To move the photography dialog to the previous or next photograph without
closing it, by arrow key, button or a horizontal swipe on touch or pen. During
a swipe the photograph and its brackets follow the finger sideways while the
neighbour, unframed, peeks in beside the frame. On release they either carry
off the way they were thrown (the carry-off) or spring back (the spring-back).
Photographs run column by column, as the grid reads on mobile, and wrap at
either end.
_Avoid_: navigate, paginate, slide, carousel

## Greeting

**Greeting**:
The title card a browser sees the first time it shows the homepage: a header
photograph, the site's name and version, and an Enter button. It also stands
alone at `/greeting`.
_Avoid_: splash, intro, landing page, separator

**Greeting overlay**:
The greeting laid over the homepage, which stays rendered, hydrated and inert
behind it and whose entrance waits until Enter dismisses it.
_Avoid_: modal, popup

**Greeted**:
The stored mark that this browser has passed the greeting; a shift-click replay
forgets it.
_Avoid_: seen, dismissed
