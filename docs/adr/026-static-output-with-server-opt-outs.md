# ADR 026: Static Output with Server Opt-Outs

## Context

The site rendered with `output: "server"`, so every route was served by the
SSR function the Netlify adapter writes (see ADR 007), with CDN caching layered
in front (see ADR 024). A first pass then marked the static surface route by
route with `export const prerender = true`, leaving some thirty flags scattered
across pages, document routes and well-known shims. Each new static page needed
its own opt-in, and the flags duplicated what the default could state once.

## Decision

The default is flipped: `output: "static"`, so prerendering is the default and
every per-page `prerender = true` flag is removed. A route opts back out with
`export const prerender = false` only when its response cannot be fixed at build
time: it handles POST or per-request validation, is an endpoint in the bypass set
of ADR 013, renders from the requested URL or a failure, would collide with
another static path, or answers differently per environment. The Netlify adapter
stays to serve those on-demand routes.

A path prefix alone is no reason to opt out: a fixed-text document such as
`/api/llms.txt` prerenders like the other section guides. A redirect whose target
is known at build time, such as `/vignettes`, is an entry in the `redirects`
config rather than a page: the adapter writes it to `_redirects` as a real 301
and emits no HTML. A prerendered redirect page would be a meta refresh, and
Netlify serves a static file before an unforced `_redirects` rule.

The homepage is prerendered although it answers `Accept: text/markdown`. It
briefly opted out so the middleware could negotiate, which made a first visit
with no cached copy wait for the function to start; one such request took 8.8 s
to its first byte. Instead the build writes the homepage's Markdown as a static
file and its `Link` and `Vary` headers into `_headers`, and a Netlify edge
function rewrites `/` to that file only for requests that name `text/markdown`.

## Consequences

### Positive

- One flag in the config replaces thirty per-page flags; a new static page needs
  no opt-in.
- Static pages skip the function entirely instead of relying on CDN-cached
  function responses.
- The middleware's prerendered bypass covers the whole static surface:
  prerendered responses skip negotiation and problem wrapping, keeping the
  `Link` header and the cache policy.

### Negative

- Prerendered output bypasses the discovery middleware's negotiation, so the
  markdown and JSON representations of static pages are unavailable from the
  static copy. This ADR records the gap without fixing it, except for the
  homepage's Markdown, handled above.
- The homepage no longer returns a 406 problem for an unsupported `Accept`.
- Neither the edge function nor the `_headers` file takes effect under the dev
  or preview servers; check them on a Netlify deploy.
- A route that needs request-time behaviour must remember to opt out; without
  `prerender = false` static output bakes its build-time response.
- The deploy still needs the SSR function for the on-demand routes, so ADR 007's
  single-filesystem constraint on the build output stands.
