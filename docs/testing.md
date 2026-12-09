# Testing

## Unit tests

`vp test` runs two projects from `vite.config.ts`. Files marked
`// @vitest-environment happy-dom` run in a fresh worker each, because modules
attach listeners to the shared `document`. Node files share workers:
`scripts/test-setup.ts` resets the module registry before each file, then
restores mocks, globals, env and timers after it. A Node test must not rely on
state another file left behind.

Wait with `vi.useFakeTimers()` and `vi.advanceTimersByTimeAsync`, not real
`setTimeout` sleeps; real waits made the suite slow.

## Smoke testing

Rendered HTML is not in `dist/` (the site is SSR), so verifying a page's markup
means requesting it from a running server.

- **Never stop or kill a dev server you did not start.** `vpx astro dev stop`
  stops the project's active server — it may belong to the developer. Do not run
  it to clean up after a smoke test.
- Before starting a server, check whether one is already listening
  (e.g. `curl -sf http://localhost:4321/`) and reuse it if so.
- If you must start a server, leave it running when done, or ask first.
- Prefer asking the developer to keep a server up rather than launching one
  yourself.

## MCP endpoint

`/mcp` serves modern and legacy clients
([ADR 023](adr/023-mcp-serves-modern-and-legacy-clients.md)); probe both paths:

```sh
curl -X POST http://localhost:4321/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"probe","version":"1"}}}'

curl -X POST http://localhost:4321/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":2,"method":"resources/list","params":{}}'
```

Both answer 200. The legacy path answers over Server-Sent Events, so the
`Accept` header must name both media types.

## Visual probing

`scripts/probe.mts` has no package script; run it through the alias loader
(`--help` lists the flags):

```sh
node --import ./scripts/alias-loader.mjs scripts/probe.mts http://localhost:4321/about \
  --viewport=390x844 --shot=/tmp/about-390.png h1 header "[data-parallax]"
```

Playwright uses the Chromium build already cached under `~/.cache/ms-playwright`,
so the probe needs no browser download. When a probe is worth running is
settled in [verification.md](verification.md).
