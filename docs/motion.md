# Motion

What `data-motion` gates, and what it does not, is in
[motion control](motion-control.md).

## Timing budget

Time-based transitions and entrances run for at most 150ms, and staggers step
50ms, so unrelated interactions share one beat. Cap library defaults that run
longer at the call site: tw-animate's accordion defaults to 200ms. Tuned off-beat
staggers stay as tuned: the glyph resolve steps 20ms, because 50ms makes a
fragment's sweep outlast its hold. Write an even stagger with
`src/lib/stagger.ts`; one with an `md:` variant stays a class table.

Exempt:

- Scroll-driven animations: progress follows scroll, not time.
- `animate-reveal-<ms>`: the call site declares its duration.
- Continuous decorative loops: icon crossfade, spin, caret blink, the fragment
  crossfade, the cut-line drift and the still-life drip.
- Icon choreography, up to about a second: the motion is the affordance, and a
  search glass that sweeps in 150ms reads as a glitch.
- `animate-rock-roll`, timed from the length of `rock.ogg`.
- The sphere flight, 900 to 2800ms by route: at 150ms it reads as a jump cut.
- The bracket aperture, at most 700ms from the photograph loading, held by a
  component test: compressed, the slit reads as a flash. It plays only on a
  deliberate open, so it is the visitor's own request; the dialog's fade and
  exit stay at 100ms. Retuning it past 700ms changes this rule, not just the
  constant.

## Traps

- The entrance rules match `animate-fade-*` by class substring, so an
  interaction animation such as `animate-paginate` must not take that prefix,
  or a skip or revisit would suppress it.
- `title-fit` gives the vertical page titles a fixed size: a viewport-relative
  one resizes them mid-scroll as mobile browser chrome collapses.

## Parallax drivers

- The scroll driver only moves layers inside `[data-parallax-scroll]` frames,
  and only on their y factor, so a `data-parallax` outside one (such as the
  still-life page headers) moves on desktop and stays still on mobile.
- The still-life card section is not a scroll frame: its cards and their copy
  carry different factors, so scrolling would pull the copy out of its brackets.
- `holdPointerParallax()` freezes only the pointer drivers running at the call,
  so the photography dialog can hold the page's while its own, started later,
  stays free.
- A layer that mounts after load starts its own driver with
  `startPointerParallax(scope)`. The photography dialog starts one once the
  aperture is whole, on wrappers, never on elements the reveal animates; frame
  and photograph factors keep the gap between them within 6 to 14px.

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

- The drip is disabled and its crops removed. Restoring it needs composite crops
  served from the site, not the CDN art, because `cdn.m4t.tf` sends no CORS
  header and WebGL rejects the upload: composite the six layers in z-order,
  inverting only the `dark:invert` layers over the dark background.
- Above 768px the footer is a fixed overlay, so the still-life card padding must
  stay taller than it. The still-life shell uses `svh`, not `dvh`, so collapsing
  mobile chrome cannot reflow the page.

## Topic files

[Transitions and the flight](motion-flight.md),
[homepage text](motion-home.md), [animated icons](motion-icons.md),
[reveal and the fold](motion-reveal.md).
