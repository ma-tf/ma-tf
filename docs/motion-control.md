# Reduced motion and the motion control

The control's states and scope are in
[ADR 019](adr/019-replay-motion-control.md). Points the code does not make
obvious:

- `data-motion` gates only entrances and reveals. The parallax drivers, page
  transitions, animated icons, the fragment loop, the cut-line drift, the
  [ring cursor](cursor.md) and shadcn's `shimmer` are not gated by it; each
  relies on its own reduced-motion handling.
- `revisit` finishes entrances at once rather than removing them, so
  [the fold](motion-reveal.md#the-fold) still converts what is below.
- A [sphere flight](motion-transitions.md#entrances) holds a first visit's
  entrance until it lands; a revisit stays a revisit.
- The entrance selector in `src/lib/client/entrance.ts` is held by a test to the
  `:is(...)` entrance rule in `global.css`; change both together. Finish
  detection counts only animations named in `ENTRANCE_KEYFRAMES`.
- `src/lib/client/entrance.ts` is the only reader of `data-flight`, and
  `src/lib/root-state.ts` the only writer of `data-motion`: the pre-paint
  script is its `VISIT_SCRIPT`.
- `gateEntrance` holds a start until the flight lands and says what a decline
  does: `drop` it, checked again on landing so a skip in flight drops it too;
  `start` at once; or `hold` as if not declined. `startScriptedEntrance` adds
  a registration that holds the phase on running.
- `startEntrancePhase` owns the phase. The control maps waiting and running to
  skip, finished, skipped and revisit to reset, and declined and none to
  hidden. Running lasts while a scripted entrance is registered or an entrance
  animation is unfinished, and an `animationstart` on an entrance element joins
  it. When the last one ends the phase waits a frame and scans the entrance
  elements again, so entrances that start as another ends, such as the projects
  rows after the typewriter, keep skip. Finished is final for the page: it
  stops listening, so later animations, such as month dates re-mounting on tag
  pagination, never bring skip back.
- The fallback is a safety net for an animation whose `finished` never
  settles. It is never armed while a scripted entrance is registered, since the
  gate guarantees those end. Otherwise it forces finished one second after the
  tracked animations are due to end, from each one's remaining delay and
  duration (five seconds when unknown), recomputed whenever the phase updates.
- A skip finishes every scripted entrance through `finishScriptedEntrances()`
  without naming any of them. A scripted entrance's `play` returns a promise;
  the registration ends and is announced when it settles, fails or throws, on
  a skip, or when the entrance calls the `end` it was prepared with. Teardown
  cancels the entrance and removes the registration without announcing it:
  the next page's control sets its own state.
- The control is server-rendered hidden and takes its first state from the
  phase when the header island starts it, so a revisit never flashes the skip
  icon.
- In reset mode a shift-click or a 500ms touch long-press replays with the
  whole `visited-pages` store forgotten. The long-press swallows its release
  click even after the replay has rebuilt the control, and the button sets
  `touch-action: none` and suppresses the callout so the browser cannot cancel
  or hijack the press.
