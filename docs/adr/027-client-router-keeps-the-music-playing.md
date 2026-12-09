# ADR 027: The Client Router Keeps the Music Playing

## Context

The header's music player is a looping `<audio>` element inside the header
island. Every navigation was a full document load, so the element was destroyed
and the loop restarted from silence on each page. The goal is music that carries
on as the visitor moves around the site.

Two approaches were considered:

- **Resume position.** Write `currentTime` to `sessionStorage` on `pagehide` and
  seek to it on the next load. The site stays an MPA, but every navigation still
  tears the element down: there is an audible gap while the next document loads,
  decodes and is allowed to play again, and autoplay can be refused after the
  load, so the music may simply stop.
- **Astro's `<ClientRouter />`** (`astro:transitions`). Navigations swap the
  document in place, and an element marked `transition:persist` is moved into
  the new page rather than replaced, so the same `<audio>` keeps playing.

## Decision

The layout renders `<ClientRouter />`, and the whole header island is persisted.
Astro re-renders a persisted island with the new page's props, so page-dependent
header state stays correct while React state, the audio element and its playback
survive. Splitting the player into its own island was rejected: its controls
sit inside the header's chip group and chrome offsets, so it would need a second
root and shared state for no gain.

Scripts that assumed a fresh document now follow one lifecycle, `onEveryPage` in
`src/lib/page-lifecycle.ts`: a page-scoped driver starts on every page and
returns a cleanup that tears down whatever it bound globally before the next
swap. Document-level delegates that already serve any page still bind once.

The router replaces `<html>`'s attributes and does not re-run the inline
pre-paint scripts, so the theme and the revisit decision
([ADR 019](019-replay-motion-control.md)) are written onto the incoming document
before the swap, from the same `visited-pages` store as the inline script.

In-site navigations that would have reloaded the page, such as the motion
control's reset, the command palette and the tag orbit, go through the router
instead, so they no longer stop the music.

Navigations keep the browser's root crossfade, shortened within
[ADR 011](011-motion-timing-budget.md). No `transition:animate` is set on
`<html>`: it would rename the root snapshot and apply to the theme sweep
([ADR 010](010-theme-transitions-via-view-transitions.md)) too, so each is
scoped to its own transition and neither inherits the other's animation.

## Consequences

### Positive

- The music plays across every in-site navigation without a gap, and its play state,
  volume and slider carry over without reading storage again.
- The header does not re-hydrate per page, so its icons do not flash.
- One lifecycle helper covers every page script: a new driver only returns its
  cleanup.

### Negative

- The site is now an SPA-style router: a new script must be wrapped in
  `onEveryPage` and tear down what it binds globally, or it runs once or leaks.
- Module state persists across pages, so anything relying on a fresh module must
  reset itself.
- The `visited-pages` rule now lives in three places: the inline script, the
  swap handler and the control's reset.
- Links the router cannot handle (non-HTML responses, external hosts,
  `data-astro-reload`) still load a new document and stop the music.
- Browsers without the View Transitions API get Astro's fallback swap.
