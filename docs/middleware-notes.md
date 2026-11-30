# Middleware notes

- The `Link` header applies to every non-API response the function serves,
  including error responses. Prerendered files do not carry it: the built
  `_headers` file declares it for `/` and `/index.md` (see
  [ADR 026](adr/026-static-output-with-server-opt-outs.md)). Negotiation and
  problem wrapping skip prerendered routes; API paths bypass all three.
- `applyCacheHeaders` (`cache.ts:12`) stamps the cache policy on every non-API
  response after the `Link` header: a `200` `GET` or `HEAD` is cached at the
  Netlify CDN (`durable`, `s-maxage`, `stale-while-revalidate`) and varies by
  `Accept`, so the negotiated HTML, markdown and JSON forms are cached
  separately; every other response is `no-store`. It also sets
  `Netlify-Vary: query=none`, so every query variant of a path shares one cache
  object while `Vary: Accept` keeps the representations apart. See
  [ADR 024](adr/024-discovery-responses-cache-at-the-cdn.md) and
  [ADR 025](adr/025-query-parameters-do-not-key-the-discovery-cache.md).
- `wideEventMiddleware` is the outermost handler; API paths are metered and
  every other path goes to the inner `discoveryMiddleware`. `requestPipeline`
  chains them with `sequence`, so the event wraps the whole request whichever
  inner branch returns.
- `securityMiddleware` sits between them and stamps `securityHeaders` on every
  function response, API paths included. Prerendered files get the same headers
  from the `/*` block of the built `_headers` file, which `static-headers.ts`
  generates from the same constant in `request-pipeline.ts`. It also hashes the
  inline scripts of every on-demand `text/html` response into the report-only
  CSP; other responses pass through unread. See
  [ADR 031](adr/031-csp-hashes-inline-scripts-per-build-and-response.md).
- One wide event is opened for every request, emitted for API paths always and
  for non-API paths at or above 400. A streaming `/ask` response defers emission
  to the stream generator. See [logging.md](logging.md) and
  [ADR 016](adr/016-wide-event-logging.md).
- Preflight returns at `middleware.ts:57` and the prerendered bypass at
  `middleware.ts:53`, both before the `status >= 400` wrap, so a 405 or 406 is
  never re-wrapped as a problem. The agent skill bypass sits at
  `middleware.ts:60`, after preflight but before negotiation, so it is
  problem-wrapped.
- The rate limiter returns `{ limited, headers }`: `limited` holds the `429`
  response when a client is over quota and is `null` otherwise; `headers`
  carries the `RateLimit-*` headers to apply to the success response. The
  response status is what the wide event records. When the
  check fails open (no client IP, missing `RATE_LIMIT_SALT`, blob-store error)
  the limiter warns on its own and returns a `null` limited with empty headers.
- `formatMarkdownResponse` returns a non-HTML response unchanged
  (`markdown.ts:18`), so the two markdown branches silently skip both conversion
  and `Vary` in that case.
- The canned problems cover 404, 405, 406 and 500; any other status falls back
  to a server-error-shaped body carrying the original status (`problems.ts:77`).
- `isResourcePath` matches any `/.well-known/*` path, not only catalogued ones
  (`catalog.ts:141`), so 405 and 406 apply more widely than descriptor
  negotiation does.
- `prefersHtml` (`negotiation.ts:71`) requires an explicit `text/html` or
  `text/*`; `acceptsSupportedRepresentation` still counts `*/*`, so a wildcard
  client is never rejected with a 406.
