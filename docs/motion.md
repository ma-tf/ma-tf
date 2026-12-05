# Motion

`src/lib/parallax.ts` turns `data-parallax*` attributes into transforms, and
`src/styles/global.css` defines the entrance and scroll-reveal utilities. This
page covers the drivers; the rest of the topic is listed at the end. For the timing rules see
[ADR 011](adr/011-motion-timing-budget.md); for the
skip, replay and revisit control see
[ADR 019](adr/019-replay-motion-control.md).

## Drivers

Three independent drivers run on every page. Two are started once by
`startParallax()` from `Layout.astro`, and each disables itself when its
breakpoint or motion condition stops holding.

| Driver  | Runs when     | Reads input | Moves                                                                                                 |
| ------- | ------------- | ----------- | ----------------------------------------------------------------------------------------------------- |
| Pointer | width ≥ 768px | `mousemove` | every `[data-parallax]` layer in `document`                                                           |
| Scroll  | width ≤ 767px | `scroll`    | `[data-parallax*]` layers inside every `[data-parallax-scroll]` frame, plus `[data-parallax-push]`    |
| Sphere  | always        | `rAF` clock | every `canvas[data-sphere-grid]`; spin (one turn per 960s) and sway at 15fps, every frame in a flight |

- The breakpoint is `(max-width: 767px)`; the pointer driver is the inverse.
- All three drivers stand down while `(prefers-reduced-motion: reduce)` matches.
- The pointer driver eases toward the cursor; the scroll driver is written
  directly. The sphere driver re-projects the wireframe each frame, so rotation
  changes the projection itself; like the parallax drivers it is not gated by
  `data-motion`.
- While a driver is animating it adds `parallax-active` to `<html>`, which turns
  on `will-change: transform` for parallax layers.

The pointer driver matches `[data-parallax], [data-parallax-x],
[data-parallax-y]` anywhere in the document; the scroll driver matches them only
inside a `[data-parallax-scroll]` frame. Page content that carries `data-parallax`
outside a scroll frame (such as the still-life page headers) moves on desktop
and stays still on mobile.

Each frame is independent: the driver reads `data-parallax-scroll-distance`,
`-drift` and `-scale` off the frame itself and builds a separate animator, so a
frame can tune its own travel and overscan. The still-life pages use two frames —
the background (`scale: 1.15`) and the card section (`scale: 1`, so the text is
not scaled).

## Fragment loop

`startHomeFragments()` (`src/features/home/runtime/fragments.ts`) runs only
where the homepage layer exists. It places up to three `[data-home-fragment]`
blocks at seeded positions clear of every `[data-fragments-avoid]` element,
types the first in at load, the next two six seconds apart, then retires the
oldest every six seconds as another types in. Typing reuses the typewriter's
character spans and interval (`src/lib/typewriter.ts`) at the hero's pace,
without a caret or the motion-control events, then resolves
([Glyph resolve](motion-resolve.md)); the loop waits for the title resolve.

Hovering or focusing a section title (`[data-title][data-wash]`) clears the
layer and grows the fragments tagged with that title's wash
(`data-fragment-topic`) one every two seconds until three are visible, then
retires the oldest and brings in the next unseen fragment every two seconds. A title with no spare fragment
re-types its three in place; leaving restarts the seeded loop.

The loop is continuous decorative motion: exempt from the 150ms budget of
[ADR 011](adr/011-motion-timing-budget.md) and not governed by the motion
control. `prefers-reduced-motion` shows placed blocks whole, without typing or
the loop, and a hovered title's fragments all at once. A `ResizeObserver`
refreshes the reserved boxes when an obstacle grows; resizes keep the visible
count. Fragments follow a gentler 2000px curve, tilting up to 12°.

## Also in this topic

- [Page transitions](motion-transitions.md) — theme sweep, crossfade, sphere flight.
- [Sideways flight and section pan](motion-sideways.md) — supplementary pages; between sections.
- [Motion attributes](motion-attributes.md) — `data-parallax*` attribute and default.
- [Glyph resolve](motion-resolve.md) — alien-font titles and fragments.
- [Cut lines](motion-cut-lines.md) — cropped text behind homepage titles.
- [Still life background](motion-background.md) — still life and footer overlap.
- [Reduced motion and the motion control](motion-control.md) — reduced-motion and `data-motion` gates.
- [Animated icons](motion-icons.md) — hand-animated Phosphor icons.
- [Reveal trigger](motion-reveal.md) — the reveal and the fold.
- [Projects entrance](motion-projects.md) — phases, typewriter sequence.
- [CSS animation utilities](motion-utilities.md) — entrances, reveals, delay tokens.
- [CSS layout and driver state utilities](motion-layout-utilities.md) — layout utilities, `parallax-active`.
