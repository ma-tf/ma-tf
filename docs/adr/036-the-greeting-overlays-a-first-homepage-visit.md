# ADR 036: The Greeting Overlays a First Homepage Visit

## Context

The **greeting** began as a page of its own at `/greeting`. Showing it on a
first visit by redirecting would cost a round trip, change the URL agents and
crawlers land on, and leave the homepage unloaded until Enter.

## Decision

The homepage renders the **greeting overlay** in its own HTML and shows it on
a first visit that lands on `/`, while the homepage hydrates behind it. A
first visit that lands on any other page sets the **greeted** mark at once, so
going home afterwards skips the greeting. The first-visit decision is that mark
in `localStorage`, read before paint and again on client navigations, and
automated browsers are never greeted. The overlay is excluded from the homepage's Markdown twin and the
ask corpus. `/greeting` remains as a page of its own.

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
