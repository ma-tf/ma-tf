# ADR 030: One Persisted Sphere Backdrop

## Context

The rotating wireframe sphere was drawn only on the homepage, inside
`HomeGrid`. The aim is to show it on every page. With the rolodex turn of the
time (since replaced by the sphere flight), two readings were prototyped in separate
worktrees:

- **A sphere per page.** `SphereBackdrop` renders inside `<main>`, sticky to the
  viewport, so each page's sphere turns with its card and restarts on load.
- **One shared sphere.** `SphereBackdrop` renders once outside `<main>` and is
  persisted across navigations, so only the page content turns in front of a
  sphere that keeps spinning.

## Decision

The sphere is one shared backdrop: the layout renders it once, outside `<main>`,
persisted across navigations as a fixed full-viewport layer behind the page.
The page background sits on `<html>` so nothing in the page covers the layer by
default. The sphere's motion carries on across navigations instead of snapping
back to the start pose.

The sphere flight and the pointer spotlight draw on this shared layer; their
behaviour is in [motion-transitions](../motion-transitions.md#sphere-flight) and
[motion-flight-route](../motion-flight-route.md). The layer is named as its own
transition snapshot only for the flight: in the ordinary crossfade `<main>` has
no name, so a named sphere would draw above the content.

## Consequences

### Positive

- The sphere reads as the space every page sits in, and the flight moves
  through it.
- One backdrop on every page instead of one per page, and no restart at each
  navigation. It now draws on canvas, its lines as strands
  ([ADR 034](034-sphere-lines-draw-as-strands.md)).

### Negative

- A page with an opaque full-page background hides the sphere at rest. Each such
  page decides whether to make its background transparent.
- The backdrop is now persisted state, like the header: a change to it must
  survive navigations and must not assume a fresh document.
- Moving to a sphere per page later means moving the component back inside
  `<main>` and dropping the persist and the snapshot name; each sphere would
  then fly as part of its card's snapshot instead of being re-projected.
