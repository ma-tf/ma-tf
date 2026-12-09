# ADR 036: The Greeting Overlays a First Homepage Visit

## Context

The **greeting** began as a page of its own at `/greeting`. Showing it on a
first visit by redirecting would cost a round trip, change the URL agents and
crawlers land on, and leave the homepage unloaded until Enter.

## Decision

- The homepage renders the **greeting overlay** in its HTML, outside `<main>`,
  hidden unless `<html>` carries `data-greeting`.
- The before-paint visit script sets `data-greeting` when the path is `/`, no
  **greeted** mark is in `localStorage`, and `navigator.webdriver` is false.
  `carryRootState` applies the same rule on client navigations, so the first
  arrival at the homepage greets however it is reached.
- The homepage hydrates behind it. `data-greeting` holds entrances as
  `data-flight` does: `gateEntrance` waits for both to clear and the entrance
  CSS pauses under either. While it shows, the page behind is `inert` and the
  root does not scroll.
- Enter marks the browser greeted, fades the overlay and removes
  `data-greeting`; on `/greeting` it marks greeted and navigates home.
- A shift-click replay forgets the greeted mark; a plain replay does not.
- `htmlToMarkdown` drops `data-markdown-skip` subtrees, so the homepage's
  Markdown twin and the ask corpus never carry the overlay.

## Considered Options

- **Redirect `/` to `/greeting`.** Rejected: an extra request, and agents
  following `/` would meet a title card instead of the homepage.
- **`sessionStorage`.** Rejected: the greeting would return with every new tab.

## Consequences

### Positive

- Crawlers, agents and visitors without JavaScript get the homepage untouched.
- The homepage is ready the moment Enter is pressed.

### Negative

- A first visit loads the homepage and the greeting together.
- The visit script and `carryRootState` must keep the same rule; tests hold
  them together.

## Applied To

- `src/lib/root-state.ts`
- `src/lib/client/entrance.ts`
- `src/features/greeting/`
- `src/features/discovery/html-markdown.ts`
- `src/pages/index.astro`
- `src/layouts/Layout.astro`
