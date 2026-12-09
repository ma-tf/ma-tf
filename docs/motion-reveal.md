# Reveal and the fold

`animate-reveal-<ms>` is trigger-based, not scroll-linked. A below-fold candidate
reveals at a `0` threshold, as soon as any of it shows, so one that layout
settling or parallax nudges into view after measurement never sits blank on
screen. The hidden state is scoped to `@media (scripting: enabled)`, so without
scripting elements stay visible with no flash.

## The fold

Whether an element plays its page-load entrance or waits for the reveal is
decided at runtime against the real viewport, not by breakpoint. A candidate
measured out of view becomes `data-fold="below"` while it is off-screen, so the
switch cannot flash.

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

`/projects` plays every row, below the fold included, so its rows carry no
`data-fold`.

- A tag's `li` carries the box's entrance, its inner box the hover lift (the
  entrance's filled `translate` would override a lift on the same element), and
  an innermost span the text's entrance. The text is there from the start, so
  the empty box already holds its final size.
- A separator is its own absolutely placed line over the row's transparent
  border, so it flickers in without fading the row's content.
- A description holds hidden with `animate-fade-up-0/0` until the typewriter
  starts, so its text never shows before the script hides it; typing changes
  only opacity, so it keeps its final size.
- The next description starts as soon as one ends; tag text does not hold it
  up. A row gates its tag text on its description in CSS, through
  `.typewriter-active` and `data-typewriter-done`, so the tag entrance restarts
  once the row is typed. A skip marks every description done, so every tag
  shows its text.
- Without JavaScript nothing waits on a script: descriptions and tag text show
  at their CSS delay.
