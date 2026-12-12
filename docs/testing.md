# Testing

## Unit tests

Files marked `// @vitest-environment happy-dom` run in a fresh worker each,
because modules attach listeners to the shared `document`. Node files share
workers for speed, and `scripts/test-setup.ts` resets state between them. Prefer
the node project and pass small doubles (`EventTarget`, an element with the few
properties under test) when a module only needs a handful of DOM APIs; reserve
happy-dom for tests that need real document structure. The rules for writing
tests are in [CODING_STANDARDS.md](../CODING_STANDARDS.md#tests).

## Ask corpus

`src/features/ask/corpus/` is pure, with the resource body injected as
`fetchBody`, so test the transformation there without a server; the
byte-identical test proves it reproduces the committed artefacts.
`scripts/generate-ask-corpus.mts` owns all I/O and spawns its own `astro dev`
on a free port to reach `astro:content`. `--check` compares hashes only, so it
cannot catch a hand-edited artefact whose hash still matches.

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

A dev server never shows a `429`
([middleware.md](middleware.md#ordering-and-gotchas)).

## MCP endpoint

Keep `legacy: "stateless"` in `src/features/mcp/handle-mcp.ts`: with
`legacy: "reject"`, 2025-era clients and agent audits that open with
`initialize` fail with a misleading version error. The production smoke test in
`prod.yml` probes both protocol paths; reuse its requests against
`localhost:4321`. A legacy request's `Accept` header must name both
`application/json` and `text/event-stream`.

## CI

Prod runs no checks or tests: it builds and deploys a `v*` tag on the trust
that Dev passed on that commit, so confirm Dev before tagging. Waiting on a dev
run was dropped because GitHub's run search by commit proved unreliable. The CV
PDF cache key is deliberately broad; narrowing it risks shipping a stale CV.

After Netlify deploys and passes its smoke test, the `neocities` job rebuilds the
static target and runs `vp run deploy:neocities --wait`. It is its own job so a
failure cannot touch `m4t.tf`. The script uploads only files whose SHA-1
differs, in few sequential requests, then deletes what the build no longer has.
It mirrors `dist-neocities/` exactly, so Neocities' starter files go too. It
waits out Neocities' 10-minute update interval, judged from the newest remote
`updated_at`.

## Visual probing

`scripts/probe.mts` has no package script; run it through the alias loader
(`--help` lists the flags):

```sh
node --import ./scripts/alias-loader.mjs scripts/probe.mts http://localhost:4321/about \
  --viewport=390x844 --shot=/tmp/about-390.png h1 header "[data-parallax]"
```

Playwright uses the Chromium build already cached under `~/.cache/ms-playwright`,
so the probe needs no browser download. If it is missing, run
`vpx playwright install chromium`: `vp run dev` and `vp run build` also need it to
regenerate the untracked `public/cv.pdf`. When a probe is worth running is
settled in [verification.md](verification.md).
