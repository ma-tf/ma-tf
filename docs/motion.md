# Motion

What `data-motion` gates, and what it does not, is in
[motion control](motion-control.md).

## Timing budget

Time-based transitions and entrances run for at most 150ms, and staggers step
50ms, so unrelated interactions share one beat. Cap library defaults that run
longer, such as `animate-accordion-down`. Tuned off-beat staggers stay as tuned:
the glyph resolve steps 20ms, because 50ms makes a fragment's sweep outlast its
hold. Write an even stagger with `src/lib/stagger.ts`; one with an `md:`
variant stays a class table.

Exempt:

- Scroll-driven animations: progress follows scroll, not time.
- `animate-reveal-<ms>`: the call site declares its duration.
- Continuous decorative loops: icon crossfade, spin, caret blink, the fragment
  crossfade, the cut-line drift and the still-life drip.
- Icon choreography, up to about a second: the motion is the affordance, and a
  search glass that sweeps in 150ms reads as a glitch.
- The sphere flight, 900 to 2800ms by route: at 150ms it reads as a jump cut.
- The bracket aperture, at most 700ms from the photograph loading, held by a
  component test: compressed, the slit reads as a flash. It plays only on a
  deliberate open, so it is the visitor's own request; the dialog's fade and
  exit stay at 100ms. Retuning it past 700ms changes this rule, not just the
  constant.

## Interactions

- `animate-paginate` slides the blog's months in on a page change. It is an
  interaction, not an entrance, so it is not named `animate-fade-*`.
- The bracket aperture plays only when the dialog opens. A step holds the last
  photograph until the next has loaded and been fitted, then crossfades the two
  within the budget while the brackets glide to the new fit.
- `animate-rock-roll`, the error-page ball, matches the length of `rock.ogg`.
- `title-fit` fixes the vertical page titles' size, so collapsing mobile browser
  chrome cannot resize them mid-scroll.

## Parallax drivers

- The scroll driver only looks inside `[data-parallax-scroll]` frames, so
  `data-parallax` outside one (such as the still-life page headers) moves on
  desktop and stays still on mobile. Under it only the y factor has any effect.
- `holdPointerParallax()` freezes every pointer driver running at the call until
  released; drivers started later stay free. The photography dialog holds the
  page's while open, so it resumes from there on the next move after close.
- Layers that mount after load start their own driver with
  `startPointerParallax(scope)`. The photography dialog starts one once the
  aperture is whole, on wrappers, never on elements the reveal animates; frame
  and photograph factors keep the gap between them within 6 to 14px.
- The still-life card section's frame uses `scale: 1` so its text is not
  scaled.

## Sphere backdrop

The layout renders one sphere outside `<main>`, persisted across navigations as
a fixed layer, with the page background on `<html>` so nothing covers it. A
sphere per page was rejected: it restarted each load, where a shared one reads
as the space every page sits in. Changes must survive navigation and not assume
a fresh document. It is a named snapshot only during a flight: in the root fade
`<main>` has no name, so a named sphere would draw above the content.

Lines wider than one device pixel draw as abutting strands of at most one device
pixel, because Chromium's accelerated canvas has a fast path only up to there; a
single wide `lineWidth` costs about three quarters of a flight's frames with no
visible sign. Re-measure before changing the stroke, the strand rule or the
canvas resolution: tests cannot measure frame rate
([verification](verification.md)).

## Still life background

- Per-page scroll choreography is passed as props from each page's `.astro`
  file. `about`, `contact` and `privacy` add no scroll parallax: their
  `<section>` stays a plain container so the card copy and brackets never drift
  apart.
- The drip canvas sits inside the parallax positioner, so it stays pinned to the
  mushroom cap. It refracts the composite crops
  `public/still-life-drip-{light,dark}.webp`, not the CDN art, because
  `cdn.m4t.tf` sends no CORS header and WebGL rejects the upload. Regenerate
  them whenever the art changes: composite the six layers in z-order with
  ImageMagick, inverting only the `dark:invert` layers over the dark background.
- Footer contract: the footer is in flow below 768px and a fixed overlay above.
  Keep the scroll-hero pages' desktop card padding (`py-12`) taller than the
  footer. The shell uses `svh`, not `dvh`, so collapsing mobile chrome cannot
  reflow the page.

## Topic files

[Transitions and the flight](motion-flight.md),
[homepage text](motion-home.md), [animated icons](motion-icons.md),
[reveal and the fold](motion-reveal.md).
