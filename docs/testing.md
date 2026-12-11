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

## Ask corpus

`src/features/ask/corpus/` is pure: it imports nothing from `node:` or
`astro:`, and the one impure step, a resource body, is injected as
`fetchBody`. Test the transformation there, without a server; the
byte-identical test proves it reproduces the committed artefacts.
`scripts/generate-ask-corpus.mts` owns all I/O and needs a running `astro dev`
to reach `astro:content`. `--check` compares hashes only, so it cannot catch a
hand-edited artefact whose hash still matches.

## Smoke testing

Prerendered pages are built to `dist/*.html`
([ADR 026](adr/026-static-output-with-server-opt-outs.md)), so read their markup
there. On-demand routes, headers and negotiation need a running server.

- **Never stop or kill a dev server you did not start.** `vpx astro dev stop`
  stops the project's active server — it may belong to the developer. Do not run
  it to clean up after a smoke test.
- Before starting a server, check whether one is already listening
  (e.g. `curl -sf http://localhost:4321/`) and reuse it if so.
- If you must start a server, leave it running when done, or ask first.
- Prefer asking the developer to keep a server up rather than launching one
  yourself.

## MCP endpoint

`/mcp` serves 2026-07-28 clients and, through `legacy: "stateless"` in
`src/features/mcp/handle-mcp.ts`, 2025-era clients that open with
`initialize`. Do not set `legacy: "reject"` without first widening the
production smoke test in `prod.yml`: standard clients and agent audits would
fail with a misleading version error. Probe both paths:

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

## CI

Prod runs no checks or tests: it builds and deploys a `v*` tag on the trust
that Dev passed on that commit, so confirm Dev before tagging. Waiting on a dev
run was dropped because GitHub's run search by commit proved unreliable. The CV
PDF cache key is deliberately broad; narrowing it risks shipping a stale CV.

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
