# ADR 035: The Bracket Aperture Is Exempt from the Timing Budget

## Context

Opening a photograph on the Photography section page showed it behind a spinner
and then all at once, with a 100ms fade. A prototype compared six reveals for
the photography dialog; the **bracket aperture** was chosen. Its brackets slide
in over 576ms and the photograph opens over 672ms, so the reveal takes about
700ms, well past the 150ms budget in
[ADR 011](011-motion-timing-budget.md). Compressed to 150ms the slit opening
reads as a flash rather than an aperture.

## Decision

- The bracket aperture is exempt from the 150ms budget and runs for at most
  **700ms**, measured from the moment the full-size photograph has loaded.
  A component test plays the reveal in a simulated DOM and fails if the
  photograph is not whole within 850ms of loading (the ceiling plus timer
  slack).
- The exemption is scoped to this reveal alone: the dialog's backdrop fade and
  its exit stay at 100ms, and no other dialog or image inherits it.
- It is justified because the visitor asks for it: it plays only after a
  deliberate click on a thumbnail, once per opening, as the showcase moment
  of the page rather than a transition towards something else.
- Reduced motion collapses it to nothing: the photograph shows whole and the
  brackets sit in place as soon as it loads.
- The motion control does not gate it. Opening a photograph is an interaction,
  not an entrance ([motion-control](../motion-control.md)), so a skip or a
  revisit leaves it playing, as it does `animate-paginate`.

## Considered Options

- **Compress to 150ms with 50ms staggers.** Rejected: at that length the
  brackets and the slit read as a glitch, the failure ADR 011 already accepts
  for icon choreography and the sphere flight.
- **Gate it by `data-motion` as well.** Rejected: the control governs what a
  page plays on its own, and a visitor who skipped the page's entrance has not
  declined a reveal they open themselves.

## Consequences

### Positive

- Opening a photograph has a distinct, framed arrival in either theme.

### Negative

- A visitor opening several photographs from the grid waits about 700ms each
  time; closing mid-reveal is always available and returns focus at once. A
  step inside the dialog skips the reveal and crossfades within the 150ms
  budget instead ([motion](../motion.md)).
- Retuning the reveal past 700ms needs this ADR revised, not just the constant.

## Applied To

- `src/features/photography/bracket-aperture.tsx`
- `src/features/photography/bracket-aperture-layout.ts`
- `src/features/photography/photography-dialog.tsx`
- `src/features/photography/photography-grid-island.tsx`
