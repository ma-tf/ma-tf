# Reveal trigger

`animate-reveal-<ms>` is not scroll-driven. `startReveal()` in
`src/lib/reveal.ts` observes every `[class*="animate-reveal"]` element and every
below-fold candidate with `IntersectionObserver`, using a root expanded 10% past
the viewport bottom. A utility element reveals once 40% of it is in view; a
below-fold candidate reveals at a `0` threshold, as soon as any of it shows, so
one that layout settling or parallax nudges into view after measurement never
sits blank on screen. It adds `is-revealed` to a utility element, or sets a candidate's
`data-fold` to `revealed`, and a transition fades it in. The utility's hidden
state is scoped to `@media (scripting: enabled)`, so without scripting, or under
reduced motion, elements stay visible with no flash. `data-motion="skipped"`
forces both kinds visible. During a sphere flight the observer starts only once
the flight lands ([Entrances](motion-sideways.md#entrances)).

## The fold

Whether an element plays its page-load entrance or waits for the reveal is
decided at runtime against the real viewport, not by breakpoint. An element
that carries `data-fold=""` and a page-load entrance on itself or its
descendants is a candidate. `startReveal()` first calls `settleFold()`
(`src/lib/fold.ts`), which measures every candidate after layout:

- In view (clipped by any scrolling ancestor):
  `data-fold="above"`, and the entrance plays at its declared delay.
- Out of view: `data-fold="below"`. `global.css` cancels the entrances on it and
  its descendants and hides it until the reveal fires. It is off-screen when
  this happens, so the switch cannot flash.

A candidate counts only while an entrance applies to it, read through
`getAnimations({ subtree: true })`. Reduced motion, `data-motion="skipped"`,
print and a `md:`-only entrance below `md` all leave no entrance, so the fold is
inert there. A revisit keeps the reveals ([ADR 019](adr/019-replay-motion-control.md)):
`data-motion="revisit"` finishes each entrance at once (zero duration and delay)
rather than removing it, so the fold still converts what is below and only the
content in view shows at once. On a flight arrival the client router fires
`astro:page-load` after the swap while `html[data-flight]` still pauses the
entrances, so the measurement happens before landing. Under print, every
candidate and reveal is forced visible and the entrances are off, so a page
prints in full.

The runtime writes only `data-fold`, so a candidate can sit inside a hydrated
island if it carries `suppressHydrationWarning`.

## Call sites

- Vignette thumbnails, still-life and developers cards, the photography
  description and cameras: every entry is a candidate at every width.
- Project rows are not candidates: the whole page plays its phased entrance,
  below the fold included ([Projects entrance](motion-projects.md)).
- The CV and blog posts have no page-load entrance or reveal: the CV is
  printable first, and a post is for reading. The prose components in
  `src/components/prose.tsx`, shared by posts and the FAQ answers, carry no
  motion.
- Photography grid: the static wrapper round each `PhotographyColumnItem`
  island is the candidate at every width, with `animate-fade-in`. From `md` it
  starts at 900ms, staggered 100ms by `row * 4 + column - 1`. Below `md` the
  columns stack after the cameras, so it starts at 1500ms, staggered 50ms by
  row within its column.
- Music: each embed, paragraph and the Walkman is a candidate at every width.
  The Mixcloud and Bandcamp islands each take a static wrapper as their
  candidate; a Bandcamp embed shows a skeleton until its slow iframe loads. Each column
  carries a stagger from `MUSIC_COLUMN_STAGGERS`, so the columns load left to
  right.
