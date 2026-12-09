# Middleware

`requestPipeline` (`src/lib/server/request-pipeline.ts`) wraps every request in
a wide event ([logging.md](logging.md)), meters API paths and hands every other
path to `discoveryMiddleware` ([ADR 008](adr/008-single-discovery-module.md)).
The vocabulary matches [GLOSSARY.md](GLOSSARY.md).

## Headers off the function path

- Prerendered files skip the middleware's `Link` header, negotiation and
  problem wrapping. The built `_headers` file declares `Link` for `/` and
  `/index.md` ([ADR 026](adr/026-static-output-with-server-opt-outs.md)).
- `securityMiddleware` stamps `securityHeaders` on every function response,
  API paths included. Prerendered files get the same headers from the `/*`
  block of the built `_headers` file, which `static-headers.ts` generates from
  the same constant, so change the constant, not `_headers`. On-demand
  `text/html` responses also get their inline scripts hashed into the CSP
  ([ADR 031](adr/031-csp-hashes-inline-scripts-per-build-and-response.md)).

## Caching

A `200` `GET` or `HEAD` is cached at the Netlify CDN and varies by `Accept`, so
the negotiated HTML, markdown and JSON forms are cached separately; everything
else is `no-store`. `Netlify-Vary: query=none` makes every query variant of a
path share one cache object while `Vary: Accept` keeps the representations
apart ([ADR 024](adr/024-discovery-responses-cache-at-the-cdn.md),
[ADR 025](adr/025-query-parameters-do-not-key-the-discovery-cache.md)).

## Ordering and gotchas

- Preflight (405, 406) and the prerendered bypass return before the
  `status >= 400` wrap, so a 405 or 406 is never re-wrapped as a problem. The
  agent skill bypass sits after preflight but before negotiation, so it is
  problem-wrapped.
- `isResourcePath` matches any `/.well-known/*` path, not only catalogued ones,
  so 405 and 406 apply more widely than descriptor negotiation does.
- `prefersHtml` requires an explicit `text/html` or `text/*`;
  `acceptsSupportedRepresentation` still counts `*/*`. A wildcard client is
  therefore never rejected with a 406, and its errors get problem+json rather
  than the HTML error page.
- `formatMarkdownResponse` returns a non-HTML response unchanged, so both
  markdown branches silently skip conversion and `Vary` in that case.
- The canned problems cover 404, 405, 406 and 500; any other status falls back
  to a server-error-shaped body carrying the original status.
- The rate limiter fails open: with no client IP, a missing `RATE_LIMIT_SALT`
  or a blob-store error it warns and lets the request through with no
  `RateLimit-*` headers.
