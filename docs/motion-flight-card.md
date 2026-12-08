# Flight card

During a [sphere flight](motion-transitions.md#sphere-flight), `<main>` is the
`flight-card` view-transition snapshot: the old page leaves as
`::view-transition-old(flight-card)` and the new one arrives as
`::view-transition-new(flight-card)`. `src/features/home/runtime/flight.ts`
moves both cards so that each page's content stays on its sphere.

## Perspective

`cardKeyframes` (`flight-path.ts`) samples the camera path every 10ms into a
`translate` and `scale` per card. Each card is a flat content plane at its
sphere centre's depth, so it scales and moves with that sphere's perspective.

## Bounds

`sphereBounds` measures the sphere's canvas (`canvas[data-sphere-grid]`) once at
launch, and falls back to the window when the canvas has no box. The card must
follow the surface the sphere is drawn on, not the viewport units:

- Its larger side sets the focal length (`focalPixels`) and the row
  spacing of the supplementary pages, as the sphere is drawn.
- `--flight-centre` is the canvas's vertical centre, the point each card scales
  about. Mobile `vh` measures the viewport with the browser toolbar hidden, so
  `50vh` would sit below the sphere's centre whenever the toolbar shows.
- `--flight-bottom` is the canvas's bottom edge, where the `clip-path` crops.

`--flight-old-top` and `--flight-new-top` keep each card's vertical placement,
so the scaling stays centred on the sphere whatever the scroll position. They
also place the `clip-path` that crops each card to the canvas, so a tall page
flies as one screen rather than its full height. All four are set on `<html>`
after the swap and removed on landing.

## Clock

The sphere is redrawn on the main thread; a running Web Animation on
`transform` and `opacity` would play on the compositor. On a busy main thread,
typical on mobile, the card would glide on while the sphere skipped frames and
fell behind it.

The cards are therefore paused as soon as they are created. Every animation
frame steps both to the elapsed `document.timeline` time, the same clock
`flightFrame()` gives the sphere driver, so card and sphere change in the same
frame. At the end of the path the cards are finished, which lets the view
transition finish and the flight land.
