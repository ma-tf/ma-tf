# ADR 030: One Persisted Sphere Backdrop

## Context

The rotating wireframe sphere was drawn only on the homepage, inside
`HomeGrid`. The aim is to show it on every page. With the rolodex turn
([ADR 028](028-rolodex-page-turn.md)), two readings were prototyped in separate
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

During a rolodex turn the sphere's `[data-grid]` layer is named `site-sphere`
and drawn live, without animation, below the card. The cards' `--background`
fill ramps from transparent to opaque at the halfway point and back, so each card
matches its settled page at either end and the two read as solid mid-turn. The
sphere is named only for the rolodex: in the ordinary crossfade `<main>` has no
name, so a named sphere would draw above the content.

`grid-spotlight.ts` still reads the pointer on the homepage only and writes the
spotlight onto the shared layer, turning it off when the page is left.

## Consequences

### Positive

- The sphere reads as the space every page sits in, and the turn shows it
  between the cards.
- One SVG pair on every page instead of one per page, and no restart at each
  navigation.

### Negative

- A page with an opaque full-page background hides the sphere: `/blog` (its
  parallax backgrounds and tint) and `/music` show it only during a turn. Each
  such page decides whether to make its background transparent.
- The backdrop is now persisted state, like the header: a change to it must
  survive navigations and must not assume a fresh document.
- Moving to a sphere per page later means moving the component back inside
  `<main>`, dropping the persist and the `site-sphere` name, and restoring an
  opaque card fill.

## Applied To

- `src/layouts/Layout.astro`
- `src/features/home/sphere.tsx`, `src/features/home/home-grid.tsx`
- `src/features/home/runtime/sphere-grid.ts`
- `src/lib/grid-spotlight.ts`
- `src/styles/global.css`
