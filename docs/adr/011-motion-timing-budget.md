# ADR 011: Motion Timing Budget

## Context

Motion durations had drifted apart: hover transitions ran at 150–200ms, page-load
entrances at 300ms, the theme sweep at 500ms, and the accordion at its library's
200ms default. Unrelated interactions therefore felt like they belonged to
different interfaces, and the longer values made the site feel sluggish.

## Decision

- Any time-based transition or entrance animation runs for at most **150ms**.
- Staggered entrances space their delays **50ms** apart (0, 50, 100, …). The
  glyph resolve is an exception: its letters start 20ms apart, because a
  50ms step makes a fragment's sweep outlast its hold.
- Also deliberate off-beat steps, kept as tuned rather than rounded to 50ms:
  the photography section nav (75ms) and photograph columns (100ms), the music
  columns and homepage title flickers (150ms), and on the blog the month dates
  (210ms) and the characters within a date (30ms). An even stagger is written
  as a start and a step with `src/lib/stagger.ts`; one with an `md:` variant,
  such as the photograph columns, stays a class table.
- Exempt from the budget: scroll-driven animations, whose progress maps to
  scroll position rather than time (`animate-fade-in-scroll`); trigger-based
  reveals whose duration is declared at the call site (`animate-reveal-<ms>`,
  default 500ms); and continuous decorative loops (`animate-icon-crossfade`,
  `animate-spin`, `caret-blink`, the homepage fragment crossfade, and the
  cut-line drift `animate-cut-line-drift-<s>`, whose loop length in seconds is
  declared at the call site).
- Also exempt: interaction-triggered icon choreography. The animated Phosphor
  icons in `src/components/icons/**`, and the CSS keyframes for the CV and reset
  icons in `src/styles/global.css`, run for up to about a second, because there
  the motion is the affordance rather than a transition towards one — a search
  glass that sweeps in 150ms reads as a glitch, not a gesture. Each icon's
  duration is declared in its own file or keyframe and may be retuned, but the
  budget does not cap it.
- Also exempt: the sphere flight, because a flight out of one sphere and into
  another in 150ms reads as a jump cut
  ([motion-transitions](../motion-transitions.md)). Its duration follows the
  route, limited to **900–2800ms** so a short flight still reads and a long one
  never drags ([motion-flight-route](../motion-flight-route.md)).
  Every other navigation keeps the 150ms root crossfade.
- Also exempt: the bracket aperture in the photography dialog, up to **700ms**
  ([ADR 035](035-bracket-aperture-exempt-from-the-timing-budget.md)).

## Consequences

### Positive

- Every interaction settles on the same short beat, so the interface feels
  snappy and internally consistent.
- Staggers stay readable: a group of four items finishes within 150ms of motion
  plus 150ms of delay.

### Negative

- The theme sweep at 150ms is a quick wipe rather than a slow reveal. If it
  reads as a flicker, it is the one candidate to exempt from this budget.
- Library animations must be capped explicitly where their default exceeds
  150ms (for example `animate-accordion-down`, which defaults to 200ms).
