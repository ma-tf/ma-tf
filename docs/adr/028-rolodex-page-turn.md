# ADR 028: Section Pages Turn Like Rolodex Cards

## Context

Every navigation crossfades the root for 150ms
([ADR 027](027-client-router-keeps-the-music-playing.md)). Moving between the
homepage and its sections read the same as any other link, with no sense of
where a section sits. The aim is to treat each page as a card on a rolodex
hinged at the right edge of the screen, its axle vertical: opening a section
swings the current card away behind while the next swings in from the
front. An earlier draft turned about a horizontal axle (`rotateX`); it read as
a vertical flip. A second turned about an upright axle at the viewport's centre,
half a viewport width behind the screen; it read as a rotating cube, so the
axle moved to the right edge.

Three mechanisms were considered:

- **`transition:animate` on `<main>`.** Astro's directive names the element and
  injects keyframes keyed on `data-astro-transition`, but its direction follows
  history (forward on push, back on traverse), not card order, and it would
  apply to every navigation.
- **View transition types** (`viewTransition.types`, matched by
  `:active-view-transition-type()`). They clear themselves, but Astro exposes
  the transition only in `astro:before-swap`, after the old snapshot is taken,
  so `<main>` would not yet carry a name; support also trails the base API.
- **A root attribute plus hand-written keyframes**, chosen.

## Decision

`rolodexTurn` in `src/lib/rolodex.ts` returns `forward` when a homepage title
(`[data-title]`) opens its page, `back` when any navigation reaches the homepage
from another page (browser Back included), and nothing otherwise, so every other
navigation keeps the root crossfade. The direction needs no section list: the
homepage is always the card being left or reached.

`startRolodex` resolves the turn on `astro:before-preparation`, sets
`data-rolodex` on `<html>` on `astro:after-preparation`, just before the router
starts the view transition, and writes it onto the incoming document in
`astro:before-swap`, because the router replaces `<html>`'s attributes
([ADR 027](027-client-router-keeps-the-music-playing.md)). After the swap it
records the old and new `<main>` tops as `--rolodex-old-top` and
`--rolodex-new-top`, which keep each card's vertical placement and the
perspective centred on the viewport whatever the scroll position. Both cards
turn about one upright axle on the viewport's right edge, in the plane of the
screen. It clears
everything when that transition's `finished` settles, unless a newer navigation
has started.

While `data-rolodex` is set, `global.css` names `<main>` `rolodex-card`, the
persisted header `site-header` and the footer `site-footer`. The chrome and the
root show the new state at once, above the card, so only the content turns:
`rotateY` to 75° and a fade over 450ms on `--ease-in-out-cubic`, with
`perspective` on the image pair. Every rule sits inside
`prefers-reduced-motion: no-preference`, and the script declines under
`reduce`, so those visitors keep the existing reduced-motion crossfade rule. The
turn is a navigation, not an entrance, so `data-motion`
([ADR 019](019-replay-motion-control.md)) does not gate it, as it does not gate
the theme sweep ([ADR 010](010-theme-transitions-via-view-transitions.md)),
which sets no `data-rolodex` and so keeps the whole root.

## Consequences

### Positive

- Sections read as cards on one hinge, and returning home reverses the swing.
- The header and its music do not move or restart.

### Negative

- At 450ms the turn is three times the budget; it is exempt in
  [ADR 011](011-motion-timing-budget.md).
- The root attribute and the two custom properties are a fourth piece of root
  state the swap must carry by hand.
- During the turn the page is two flat snapshots; anything animating inside
  `<main>` freezes, and a tall page is captured only near the viewport.
- Without the View Transitions API, Astro's fallback swap runs with no turn.
  Firefox before 144 lacks same-document view transitions, and 3D transforms on
  the pseudo-elements are least tested outside Chromium.

## Applied To

- `src/lib/rolodex.ts`
- `src/layouts/Layout.astro`
- `src/styles/global.css`
