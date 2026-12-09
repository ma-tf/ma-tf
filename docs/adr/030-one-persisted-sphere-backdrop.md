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

The sphere is one shared backdrop. `Layout.astro` renders `SphereBackdrop`
(`src/features/home/sphere.tsx`) as the first child of `<body>`, wrapped in
`transition:persist="site-sphere"`, as a fixed full-viewport layer behind the
page. `HomeGrid` keeps only its washes. The page background moves from `<body>`
to `<html>` so nothing in the page covers the layer by default.

`startSphereGrid` keeps its elapsed time at module level, so the angle and the
camera sway carry on across the teardown and restart at each navigation instead
of snapping back to the start pose. Reduced motion still draws the static start
pose.

During a sphere flight ([motion-transitions](../motion-transitions.md)) the
backdrop's
`[data-grid]` layer is named `site-sphere` and drawn live, without animation,
below the card, and the sphere driver draws the current page's sphere, the
destination's and any sphere passed on the way. At rest it draws only the current page's. The
cards are not filled, so the spheres show between the content. A sideways flight or
section pan also clears the depth fog the sphere driver paints on its canvases, so the
pulled-back spheres show
([motion-sideways](../motion-transitions.md)). The
sphere is named only for the flight: in the ordinary crossfade `<main>` has no
name, so a named sphere would draw above the content.

`grid-spotlight.ts` reads a fine pointer on every page, listening on `<html>`,
and writes the spotlight onto the shared layer, so it lights whichever spheres
are drawn; reduced motion turns it off. It turns off when the page is left. The homepage's `data-home-shell` hook
no longer feeds the spotlight, only the wires.

## Consequences

### Positive

- The sphere reads as the space every page sits in, and the flight moves
  through it.
- One backdrop on every page instead of one per page, and no restart at each
  navigation. It now draws on canvas, its lines as strands
  ([ADR 034](034-sphere-lines-draw-as-strands.md)).

### Negative

- A page with an opaque full-page background hides the sphere at rest, as on
  `/music`. Each such page decides whether to make its background transparent.
- The backdrop is now persisted state, like the header: a change to it must
  survive navigations and must not assume a fresh document.
- Moving to a sphere per page later means moving the component back inside
  `<main>` and dropping the persist and the `site-sphere` name; each sphere
  would then fly as part of its card's snapshot instead of being re-projected.

## Applied To

- `src/layouts/Layout.astro`
- `src/features/home/sphere.tsx`, `src/features/home/home-grid.tsx`
- `src/features/home/runtime/sphere-grid.ts`
- `src/lib/grid-spotlight.ts`
- `src/styles/global.css`
