# Reveal and the fold

`animate-reveal-<ms>` is trigger-based, not scroll-linked, and entrances reach it
only through the fold. A below-fold candidate reveals at a `0` threshold, as soon
as any of it shows, so one that layout settling or parallax nudges into view
after measurement never sits blank. The hidden state is scoped to
`@media (scripting: enabled)`, so without scripting nothing is hidden.

## The fold

Whether an element plays its page-load entrance or waits for the reveal is
decided at runtime against the real viewport, not by breakpoint. A candidate
measured out of view becomes `data-fold="below"` while it is off-screen, so the
switch cannot flash.

- A candidate marked `data-fold="settle"` does not wait for the reveal: measured
  out of view it becomes `data-fold="settled"` and shows its final state, with no
  entrance and no reveal. The `/projects` rows use this, so a row below the fold
  shows at once and only rows in view play the typewriter.
- A candidate counts only while an entrance applies to it, read through
  `getAnimations({ subtree: true })`. Reduced motion, `data-motion="skipped"`,
  print and a `md:`-only entrance below `md` leave no entrance, so the fold is
  inert there.
- On a flight arrival the client router fires `astro:page-load` after the swap
  while `html[data-flight]` still pauses the entrances, so the fold is measured
  before landing.
- The runtime writes only `data-fold`, so a candidate can sit inside a hydrated
  island if it carries `suppressHydrationWarning`.
- The CV and blog posts have no page-load entrance or reveal: the CV is
  printable first, and a post is for reading. The prose components, shared by
  posts and the FAQ answers, carry no motion.

## Projects entrance

- A tag's entrance and its hover lift sit on separate elements, because the
  entrance's filled `translate` would override a lift on the same element.
- A description holds hidden until the typewriter starts, so its text never
  shows before the script hides it; typing changes only opacity, so the row
  keeps its final size.
- Tags gate on their row's description in CSS, so a skip, which marks every
  description done, shows every tag's text.
- The typewriter measures the fold only once the fonts load, and the motion
  control waits only on what it types. Without JavaScript the text shows at its
  CSS delay.
