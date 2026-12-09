# Motion

Timing rules and every exemption from the 150ms budget are in
[ADR 011](adr/011-motion-timing-budget.md); the skip, replay and revisit control
and its scope are in [ADR 019](adr/019-replay-motion-control.md).

## Parallax drivers

- None of the drivers (pointer, scroll, sphere) is gated by `data-motion`; each
  has only its own reduced-motion handling.
- The scroll driver only looks inside `[data-parallax-scroll]` frames, so page
  content that carries `data-parallax` outside one (such as the still-life page
  headers) moves on desktop and stays still on mobile.
- Under the scroll driver only the y factor has any effect.
- Each frame tunes its own travel and overscan: the still-life card section uses
  `scale: 1` so the text is not scaled.

## CSS utilities

- `animate-reveal-*` has no call sites: entrances reach the reveal through
  [the fold](motion-reveal.md#the-fold). `animate-fade-in-scroll` has none either.
- `animate-paginate` slides the blog's months in when the page changes. It is an
  interaction, not an entrance, so it is not named `animate-fade-*`: the
  revisit, skip and flight rules leave it alone and only reduced motion stops it.
- `animate-rock-roll` is the error-page ball; its length matches `rock.ogg`.
- `title-fit` is a fixed display size for the vertical page titles, so
  collapsing mobile browser chrome cannot resize them mid-scroll.
- The glyph resolve is attribute CSS rather than a utility
  ([Homepage text](motion-home.md)).

## Topic files

- [Page transitions](motion-transitions.md) — theme sweep, crossfade, sphere
  flight, entrances after a flight.
- [Flight route and card](motion-flight-route.md) — timing, speed, jostle, the
  flight card's clock.
- [Homepage text](motion-home.md) — glyph resolve, fragment loop, cut lines.
- [Still life background](motion-background.md) — drip, footer overlap.
- [Reduced motion and the motion control](motion-control.md).
- [Animated icons](motion-icons.md) — registry divergences.
- [Reveal and the fold](motion-reveal.md) — including the projects entrance.
