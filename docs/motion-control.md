# Reduced motion and the motion control

The control's states and scope are in
[ADR 019](adr/019-replay-motion-control.md). Points the code does not make
obvious:

- `data-motion` gates only entrances and reveals. The parallax drivers, page
  transitions, animated icons, the fragment loop, the cut-line drift and shadcn's
  `shimmer` are not gated by it; each relies on its own reduced-motion handling.
- `revisit` finishes entrances at once rather than removing them, so
  [the fold](motion-reveal.md#the-fold) still converts what is below.
- A [sphere flight](motion-transitions.md#entrances) holds a first visit's
  entrance until it lands; a revisit stays a revisit.
- The entrance selector in `src/lib/client/entrance.ts` is held by a test to the
  `:is(...)` entrance rule in `global.css`; change both together.
- A skip finishes every scripted entrance through `finishScriptedEntrances()`
  without naming any of them, so a new scripted entrance only needs to register
  with `createScriptedEntrance`.
- The control is server-rendered hidden and takes its first state from
  `data-motion` when the header island starts it, so a revisit never flashes
  the skip icon.
- In reset mode a shift-click or a 500ms touch long-press clears the whole
  `visited-pages` store first. The long-press swallows its release click even
  after the replay has rebuilt the control, and the button sets
  `touch-action: none` and suppresses the callout so the browser cannot cancel
  or hijack the press.
