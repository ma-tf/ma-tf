# Flight route and card

Code: `flightRoute` in `src/features/home/runtime/flight.ts` guards the
navigation; `planFlight` in `flight-plan.ts` turns two pages' places into a
route through the passage between them; `flight-path.ts` flies it.

## Timing

A flight moves at one speed along a perceptual length, after van Wijk and
Nuij's smooth zoom: depth counts as the logarithm of the ratio of eye distances,
and a pan counts in widths of the sphere canvas's longer side.

- Without `PAN_WEIGHT`, the homepage to a section and to About come out the
  same length, and the second would lose its pan.
- A run's pan grows sublinearly in steps along the row, so the camera cruises
  faster on longer runs. Measured: a move to the next sphere takes 1380ms on a
  desktop and 1120ms on a phone, and on any screen each further sphere adds
  about 230, 150 and then 130ms.
- The 2800ms limit is set by Blog to About and Blog to CV (2640ms on a desktop),
  whose homepage corner should keep its full braking; only the longest routes,
  such as Blog to Developers, reach it. On a capped route the whole profile
  speeds up evenly, so the corner keeps its depth.

## Speed profile

Forward and back keep their cubic curve. The sideways flight and section pan
set a speed along the curve's perceptual length, like a car braking for bends:

- They launch at a fraction of cruise speed rather than from rest, so the cards
  move in the first frames.
- They brake at each sphere passed in proportion to how sharply the path turns
  there; a straight pass along the row keeps cruising. The dip is narrowed so
  it never reaches past a neighbouring sphere.
- The camera's world speed is matched on both sides of every waypoint, and the
  speed and its slope are continuous, so it never jumps or jerks. A corner adds
  time; a flight with no corner takes as long as it would without braking.

## Jostle

Phases are seeded from the two pages' paths, so a route always shakes the same
way. The amplitude scales with the current speed as a share of cruise (so a
faster cruise on a long run does not shake harder) and with `sin(πt)`, so it
calms at a corner and is zero at both ends, so a flight starts and lands
exactly. Cards and spheres read the same camera, so they shake together.
Measured: up to about 4px at 1920×1080 and under 2px on a phone.

## Flight card

`<main>` is the `flight-card` view-transition snapshot.

- `sphereBounds` measures the sphere's canvas, not the viewport, because the
  card must follow the surface the sphere is drawn on. Mobile `vh` measures the
  viewport with the browser toolbar hidden, so `50vh` would sit below the
  sphere's centre whenever the toolbar shows.
- The `clip-path` crops each card to the canvas, so a tall page flies as one
  screen rather than its full height.
- The sphere is redrawn on the main thread, but a running Web Animation on
  `transform` and `opacity` plays on the compositor. On a busy main thread,
  typical on mobile, the card would glide on while the sphere skipped frames.
  So the cards are paused as soon as they are created and every animation frame
  steps both to the time elapsed on the flight session's clock
  (`flight-session.ts`), which starts on the first frame after `ready` and is
  read at each frame's timestamp by both the cards and the sphere driver. At
  the end of the path the cards are finished, which lets the view transition
  finish and the flight land.

## Flight session

`flight-session.ts` holds at most one flight and refuses a step from any
other, so a stale navigation's swap, `ready` or landing does nothing:

```text
planned -> prepared -> swapping -> animating -> landed
   any phase -> abandoned
```

`swapping` is entered at `astro:before-swap`, before the swap happens. A flight
is abandoned when a newer navigation interrupts it, its navigation's signal
aborts, the router has no native view transition or `ready` rejects; each
clears the flight's attribute and styles from the page.
