# Middleware

`requestPipeline` (`src/lib/server/request-pipeline.ts`) meters API paths and
hands every other path to `discoveryMiddleware`
([ADR 008](adr/008-single-discovery-module.md),
[ADR 013](adr/013-api-endpoints-bypass-the-discovery-middleware.md)).

## Representation map

`representationMap` (`src/features/discovery/representations.ts`) says what a
path is (page, markdown twin, discovery resource, API, redirect or asset) and
which tier serves it. The edge function's excluded paths, the build's twins and
`selectRepresentation` read it; it stays free of aliases and
`import.meta.env` so the edge and `astro.config.mjs` can load it. `catalog.ts`
binds it to the resource catalogue.

## Headers off the function path

- Prerendered files skip the middleware's `Link` header, negotiation and
  problem wrapping, so the build writes each page's markdown twin and the
  built `_headers` file declares `Link` and `Vary` for every page and twin
  ([ADR 026](adr/026-static-output-with-server-opt-outs.md)). The
  `markdown-twin` edge function does the `Accept` negotiation for pages.
- `astro:build:done` writes `_headers` once with `staticHeaders`
  (`static-headers.ts`). Values that need Vite's `import.meta.env`, such as the
  `Link` value that depends on `askEnabled`, and `securityHeaders` reach it from
  the prerendered `static-header-inputs.ts` route as JSON, which the hook then
  deletes. Change the constants, not `_headers`.
- `_headers` also caches `/_astro/*`, the hashed build assets, as immutable for a
  year at the browser and the CDN. There is no `netlify.toml`.

## Caching

`Netlify-Vary: query=none` makes every query variant of a path share one cache
object while `Vary: Accept` keeps the HTML and markdown representations
apart ([ADR 024](adr/024-discovery-responses-cache-at-the-cdn.md)).

## Ordering and gotchas

- Preflight (405, 406) and the prerendered bypass return before the
  `status >= 400` wrap, so a 405 or 406 is never re-wrapped as a problem.
- `isResourcePath` matches any `/.well-known/*` path, not only catalogued ones,
  so 405 and 406 apply to uncatalogued well-known paths too. An agent skill's
  `SKILL.md` is a resource in the map, not a twin, so it is never negotiated.
- A discovery resource is served only in its own media type or as its markdown
  twin; there is no JSON form of a non-JSON resource
  ([ADR 026](adr/026-static-output-with-server-opt-outs.md)).
- `prefersHtml` requires an explicit `text/html` or `text/*`;
  `acceptsSupportedRepresentation` still counts `*/*`. A wildcard client is
  therefore never rejected with a 406, and its errors get problem+json rather
  than the HTML error page.
- `formatMarkdownResponse` returns a non-HTML response unchanged, so both
  markdown branches silently skip conversion and `Vary` in that case.
- The canned problems cover 404, 405, 406 and 500; any other status falls back
  to a server-error-shaped body carrying the original status.
- The rate limiter fails open: with no client IP, a missing `RATE_LIMIT_SALT`
  or a blob-store error it records a degradation ([ADR 016](adr/016-wide-event-logging.md)) and
  lets the request through with no `RateLimit-*` headers. It is off entirely
  under `astro dev`.
