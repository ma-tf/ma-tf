# Motion

`src/lib/parallax.ts` turns `data-parallax*` attributes into transforms, and
`src/styles/global.css` defines the entrance and scroll-reveal utilities. This
page covers the drivers; the rest of the topic is listed at the end. For the
timing rules see [ADR 011](adr/011-motion-timing-budget.md); for the skip,
replay and revisit control see [ADR 019](adr/019-replay-motion-control.md).

## Drivers

| Driver  | Runs when     | Moves                                                                                     |
| ------- | ------------- | ----------------------------------------------------------------------------------------- |
| Pointer | width ≥ 768px | every `[data-parallax]` layer in `document`                                               |
| Scroll  | width ≤ 767px | `[data-parallax*]` layers inside a `[data-parallax-scroll]` frame, `[data-parallax-push]` |
| Sphere  | always        | every `canvas[data-sphere-grid]`, at 15fps and every frame in a flight                    |

- All three stand down under reduced motion but none is gated by
  `data-motion`.
- `parallax-active` on `<html>` turns on `will-change: transform` only while
  a driver is animating.

Because the scroll driver only looks inside frames, page content that carries
`data-parallax` outside one (such as the still-life page headers) moves on
desktop and stays still on mobile. Each frame tunes its own travel and
overscan: the still-life card section uses `scale: 1` so the text is not
scaled.

## Fragment loop

The homepage fragments (`src/features/home/runtime/fragments.ts`) type in and
then resolve ([Glyph resolve](motion-resolve.md)), reusing the typewriter
without its caret or motion-control events. Hovering a section title swaps the
loop for fragments on that title's topic; leaving restarts it.

The loop is continuous decorative motion: exempt from the 150ms budget of
[ADR 011](adr/011-motion-timing-budget.md) and not governed by the motion
control. Reduced motion shows the fragments whole, without typing or the loop.

## Also in this topic

- [Page transitions](motion-transitions.md) — theme sweep, crossfade, sphere flight.
- [Sideways flight and section pan](motion-sideways.md) — supplementary pages; sections.
- [Flight route and timing](motion-flight-route.md) — waypoints, speed, jostle.
- [Motion attributes](motion-attributes.md) — `data-parallax*`.
- [Glyph resolve](motion-resolve.md) — alien-font titles and fragments.
- [Cut lines](motion-cut-lines.md) — cropped text behind homepage titles.
- [Still life background](motion-background.md) — still life and footer overlap.
- [Reduced motion and the motion control](motion-control.md) — `data-motion` gates.
- [Animated icons](motion-icons.md) — hand-animated icons.
- [Reveal trigger](motion-reveal.md) — the reveal and the fold.
- [Projects entrance](motion-projects.md) — phases, typewriter sequence.
- [CSS animation utilities](motion-utilities.md) — entrances, reveals, delay tokens.
- [CSS layout and driver state utilities](motion-layout-utilities.md) — `parallax-active`.
