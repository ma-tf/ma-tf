# ADR 034: Sphere Lines Draw as Strands

## Context

The sphere backdrop draws on canvas (`src/features/home/runtime/sphere-grid.ts`).
Its line weighs 0.75 units of the 1000-unit drawing space, so it scales with the
viewport: about 1.44 device pixels at 1920 wide.

Chromium's accelerated canvas strokes lines up to one device pixel wide on a fast
path. Above that it collapses: in headless Chromium at 1920×1080, a sideways
flight presented 80 of about 84 frames at a 1.00px stroke and 21 at 1.01px.

## Decision

A line wider than one device pixel is drawn as several abutting strands, each at
most one device pixel wide, offset sideways from the line so that together they
weigh 0.75 units. `strandsFor` sets the count from the canvas size, and
`toWireframe` builds the offset strands.

## Consequences

### Positive

- The backdrop keeps the shipped line weight at any viewport size and pixel
  ratio, and the flight keeps its frame rate.

### Negative

- Drawing one line as strands looks like needless complexity. Collapsing it back
  to a single `lineWidth` costs about three quarters of the frames with no
  visible sign of it.
- The rule depends on a Chromium fast path. Re-measure before changing the
  stroke, the strand rule or the canvas resolution; the test suite cannot
  measure frame rate ([verification](../verification.md)).

## Applied To

- `src/features/home/runtime/sphere-grid.ts`
