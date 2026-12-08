# ADR 011: Motion Timing Budget

## Context

Motion durations had drifted apart: hover transitions ran at 150–200ms, page-load
entrances at 300ms, the theme sweep at 500ms, and the accordion at its library's
200ms default. Unrelated interactions therefore felt like they belonged to
different interfaces, and the longer values made the site feel sluggish.

## Decision

- Any time-based transition or entrance animation runs for at most **150ms**.
- Staggered entrances space their delays **50ms** apart (0, 50, 100, …). The
  glyph resolve is the one exception: its letters start 20ms apart, because a
  50ms step makes a fragment's sweep outlast its hold.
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
- Also exempt: the sphere flight, whose route the two pages' fixed positions
  decide, because a flight out of one sphere and into another in 150ms reads as
  a jump cut ([motion-transitions](../motion-transitions.md)). It replaced the
  450ms rolodex turn. A flight has no fixed duration: it moves at one speed
  along its perceptual length (depth counted logarithmically, pans in canvas
  widths), passing the spheres of the pages in between, limited to
  **900–2800ms** so a short flight still reads and a long one never drags.
  Fixed durations (900ms forward and back, 1400ms sideways and section pan)
  were dropped once pages took fixed positions, because flights then vary from
  one section depth to a run past four spheres; a long straight run cruises
  faster rather than taking proportionally longer. The sideways flight and section
  pan ease in from a moving start, brake for each sharp corner and ease out
  over the whole route rather than in fixed phases. The limit is 2800ms, twice
  the old fixed 1400ms sideways flight, so the corner on Blog to About (2640ms)
  is not squeezed, and the camera's slight jostle is part of the flight, not
  separate motion ([motion-flight-route](../motion-flight-route.md)).
  Every other navigation keeps the 150ms root crossfade.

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

## Applied To

- `src/styles/global.css`
- `src/features/home/runtime/flight-path.ts` (the sphere flight)
- `src/features/blog/blog.tsx`
- `src/components/ui/accordion.tsx`
- `src/features/vignettes/vignette-thumbnail.tsx`
- `src/components/icons/**`
- `src/features/home/runtime/fragments.ts`
- `src/features/home/home-cut-lines.tsx` (the cut-line drift)
- `src/lib/home-load.ts`, `src/lib/glyph-resolve.ts` (the glyph resolve: 90ms per
  letter, 20ms apart)
- Page-load entrance delays across `src/pages/` and `src/features/`
