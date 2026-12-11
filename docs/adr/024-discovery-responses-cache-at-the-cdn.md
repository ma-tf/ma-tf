# ADR 024: CDN Cache Policy

## Context

Since [ADR 026](026-static-output-with-server-opt-outs.md), only on-demand routes go through the
SSR function, and Netlify does not cache function responses by default, so every request to one
invokes the function. Concurrency and cold starts push a warm 250 ms response into seconds: a
burst of twenty-five concurrent requests measured between five and ten seconds.

Netlify also factors every query parameter into a function's cache key, so `/?utm_source=one` and
`/?utm_source=two` are distinct objects, each populated by an invocation. Nothing in the site reads
a query parameter: every route resolves from the pathname and `Astro.params`. The default lets any
caller, a marketing link, a crawler or an attacker, mint unbounded cache objects and force origin
invocations for identical content. `Netlify-Vary` can key on a subset of query keys, but its
grammar has no way to say "none": the subset requires at least one key.

## Decision

`applyCacheHeaders` in `src/features/discovery/cache.ts` owns one policy, applied by the discovery
middleware to every non-API response, and no route sets its own `Cache-Control`.

The core is `Netlify-Vary: query=none`, set unconditionally so every response for a URL carries
the same value, as Netlify requires. The key `none` is reserved: no request carries it, so by
Netlify's documented non-match rule every query variant of a path shares one cache object.
`query-params.test.ts` fails if `searchParams`, `URLSearchParams` or `.search` appears in non-test
source under `src/`, so a route that starts reading a query parameter forces this decision to be
revisited rather than silently serving one object for every value.

Around it:

- A successful `GET` or `HEAD` carries `Cache-Control: public, max-age=0, must-revalidate` for the
  browser and `Netlify-CDN-Cache-Control: public, durable, s-maxage=3600,
  stale-while-revalidate=86400` for the CDN, and appends `Vary: Accept`, so the negotiated HTML,
  markdown and JSON forms are distinct objects.
- Any other response carries `Cache-Control: no-store`.

The browser always revalidates, so a deploy cannot leave stale markup in a visitor's cache.
Netlify invalidates the CDN on every atomic deploy, so `s-maxage` only bounds how long an edge
node reuses a copy; `durable` shares that copy across nodes, and `stale-while-revalidate` keeps a
revalidating request off a cold start.

## Consequences

### Positive

- A caller cannot fragment the cache or force invocations by varying a query string, and tracking
  parameters create no duplicate objects.
- A warm edge copy answers most requests without invoking the function.
- Caching cannot cross the content negotiation, and the policy is one module.

### Negative

- `query=none` relies on a reserved key and the non-match rule, not a documented "ignore query"
  feature; a request carrying `?none=…` would vary.
- Adding a route that reads a query parameter means changing this policy and its guard test.
- After an edge copy expires, an in-flight revalidation can return the previous copy once.
- The policy is one constant, so a route needing a different lifetime must opt out of the helper.
- The CDN's behaviour (`Cache-Status`, `Age`, a `durable` hit, whether `Netlify-Vary` replaces
  Netlify's default) is observable only on a deploy.
