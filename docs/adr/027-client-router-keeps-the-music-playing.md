# ADR 027: The Client Router Keeps the Music Playing

## Context

The header's music player (`src/components/header-audio.tsx`) is a looping
`<audio>` element inside the header island. Every navigation was a full document
load, so the element was destroyed and the loop restarted from silence on each
page. The goal is music that carries on as the visitor moves around the site.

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

`Layout.astro` renders `<ClientRouter />`. The whole header island is persisted
with `transition:persist="site-header"` in `src/components/Header.astro`; Astro
re-renders a persisted island with the new page's props, so `currentPath` (the
CV chip) stays correct while React state, the audio element and its playback
survive. Splitting the player into its own island was rejected: its controls
sit inside the header's chip group and chrome offsets, so it would need a second
root and shared state for no gain.

Scripts that assumed a fresh document now follow one lifecycle,
`onEveryPage(start)` in `src/lib/page-lifecycle.ts`: it runs `start` at once,
calls the returned cleanup on `astro:before-swap` and runs `start` again on the
following `astro:page-load`. Page-scoped drivers (parallax, reveal, sphere,
wires, fragments, typewriter, preview, spotlight, scroll-to-top, cameras, rock
ball, the 404 command button, the motion control) return a cleanup that removes
window and document listeners, observers, timers and animation frames.
Document-level delegates that already serve any page (`startSfx`,
`startHomeSwitch`, hit tracking, the ask tool) still bind once.

The router replaces `<html>`'s attributes with the incoming page's, and the
inline pre-paint scripts do not re-run. `src/lib/root-state.ts` therefore writes
the `.dark` class and the `data-motion="revisit"` decision onto the incoming
document in `astro:before-swap`, using the same `visited-pages` store as the
inline script ([ADR 019](019-replay-motion-control.md)). A sphere flight
holds the entrance until it lands ([Entrances](../motion-transitions.md#entrances)). `html[data-switching]` is cleared on swap
rather than carried, since no title is open on the new page.

The motion control's reset now forgets the page and replays it with
`navigate(location.href, { history: "replace" })` instead of reloading, so a
reset no longer stops the music. The command palette and the tag orbit navigate
through the router for the same reason.

Navigations keep the browser's root crossfade, shortened to 150ms in
`global.css` under `html[data-astro-transition]`, which the router sets only
while it navigates, within [ADR 011](011-motion-timing-budget.md). No
`transition:animate` is set on `<html>`: it would rename the root snapshot and
apply to the theme sweep too. The sweep
([ADR 010](010-theme-transitions-via-view-transitions.md)) is scoped to
`html[data-theme-sweep]`, set by `toggleTheme` for its own view transition, so
neither inherits the other's animation. Both are off under
`prefers-reduced-motion`.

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

## Applied To

- `src/layouts/Layout.astro`
- `src/components/Header.astro`, `src/components/header.tsx`
- `src/lib/page-lifecycle.ts`, `src/lib/root-state.ts`
- `src/lib/motion-control.ts`, `src/stores/theme.ts`, `src/styles/global.css`,
  `src/features/home/runtime/flight.ts`
- The page-scoped drivers in `src/lib/` and the `<script>` blocks in
  `src/components/Footer.astro`, `src/components/rock-ball.astro`,
  `src/pages/photography.astro` and `src/pages/404.astro`
