# ADR 040: Live Cursors Relay Through a Cloudflare Durable Object

Status: Proposed

## Context

Live cursors show other readers' pointers on the same page as small dots, which
needs a server that holds a WebSocket open and fans each position out to the
other readers on that page. Netlify cannot hold one: Functions are ephemeral
and stop at 60 s, Edge Functions are separate isolates with nowhere shared to
fan out, and Netlify Server does not run Astro yet. The Blobs presence
heartbeat polls every 30 s, which is far too slow for a pointer.

## Decision

- A Worker on `cursors.m4t.tf` relays live cursors through a hibernating
  Durable Object written with `partyserver`, alongside Netlify. The Worker sits
  outside the Astro root; DNS is already on Cloudflare
  ([ADR 015](015-cloudflare-dns-with-netlify-managed-certificates.md)).
- The account stays on the Cloudflare Free plan, whose limits are hard: past
  them, operations fail until the daily reset at 00:00 UTC, so usage stops
  rather than bills
  ([pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)).
- A position is a cursor anchor, an element marked `data-cursor-anchor`, plus a
  fraction within its box, so it lands on the same element at any width.
  Viewport fractions are the fallback.
- It covers every page, with one room per page. A room must be a path in the
  page inventory.
- Coarse or no-hover pointers open no socket and draw no cursors. Under reduced
  motion, remote cursors are hidden but the visitor's own pointer is still
  sent. Privacy mode has no effect.
- There is no auth token. The relay checks `Origin`, caps sockets per IP hash
  and messages per socket, rejects frames over 64 bytes, and rebroadcasts only
  numbers it has parsed and clamped.
- The Blobs presence keeps the online count for now.

## Considered Options

- **Netlify Blobs polling.** Rejected: 20 readers at 20 Hz is about 400
  invocations a second each way, with poll latency on top.
- **Hosted PartyKit.** Rejected: the platform shut down in October 2026.
  `partyserver` is its library successor.
- **Liveblocks.** Rejected: 10 connections per room below a $600/month plan,
  plus a public key and a third-party `connect-src`.
- **Ably.** Rejected: the Free plan's 50 messages a second per channel is
  exceeded by three readers, and every reader counts as a monthly user.

## Consequences

### Positive

- Outgoing messages are free and an idle object hibernates, so fan-out costs
  nothing and quiet pages cost nothing.
- The static build, Netlify and the certificate set-up are unchanged.

### Negative

- A second platform to deploy: `wrangler deploy` and the custom domain are
  manual, outside the Netlify pipeline.
- When the daily cap is hit, live cursors stop until 00:00 UTC. The Free
  limits are per account, so other Workers on it share them.
- `wss://cursors.m4t.tf` must be in the static CSP list, since prerendered
  pages take their CSP from the built `_headers`
  ([ADR 031](031-csp-hashes-inline-scripts-per-build-and-response.md)).
- `Origin` stops other sites embedding the relay, not a scripted client; the
  caps are the cost guard.
- Pointer positions leave the site, so the privacy notice must say they go to
  other readers through Cloudflare and are not stored.
- A navigation tells both rooms the way the reader went or came, as a passage
  the relay derives from the page inventory. It never sends the path, but the
  direction can name the section or side, so the privacy notice says so.
