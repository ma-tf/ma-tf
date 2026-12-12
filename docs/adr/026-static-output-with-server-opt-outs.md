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
stays to serve those on-demand routes. The static target, which has no adapter,
prerenders 404 as `not_found.html` and drops 500.

A path prefix alone is no reason to opt out: a fixed-text document such as
`/api/llms.txt` prerenders like the other section guides. A redirect whose target
is known at build time, such as `/vignettes`, is an entry in the `redirects`
config rather than a page: the adapter writes it to `_redirects` as a real 301
and emits no HTML. A prerendered redirect page would be a meta refresh, and
Netlify serves a static file before an unforced `_redirects` rule.

The homepage is prerendered although it answers `Accept: text/markdown`. It
briefly opted out so the middleware could negotiate, which made a first visit
with no cached copy wait for the function to start; one such request took 8.8 s
to its first byte. Instead the build writes the markdown twin of every
prerendered page beside its HTML (`about.html` gives `about.md`), and declares
each page's `Link` and `Vary` headers, each twin's media type and each
discovery resource's catalogue media type in `_headers`.
A Netlify edge function rewrites a page path to its twin only for requests that
prefer `text/markdown`. Which paths are pages, and so which the edge skips, is
read from the representation map rather than restated per tier.

The function cannot serve these twins itself: its bundle holds no prerendered
page, so rewriting a `.md` request to one throws, which gave a 500. A `.md`
request that reaches the function for such a page gets a 404; any other error
from the rewrite gives a 500.

Discovery resources no longer answer `Accept: application/json` with their JSON
document or a typed descriptor. Every discovery resource is prerendered, so the
middleware branches that did so never ran in production, nothing consumed them,
and the `is-agentic` agent-readiness audit ([ADR 008](008-single-discovery-module.md))
scores none of them; the guides and OpenAPI stopped promising them. Each resource
keeps its own media type and its markdown twin, and errors still negotiate
`application/problem+json` and markdown.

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

- Prerendered output bypasses the discovery middleware's negotiation; the
  markdown twins, handled above, close that gap for markdown.
- The homepage no longer returns a 406 problem for an unsupported `Accept`.
- Neither the edge function nor the `_headers` file takes effect under the dev
  or preview servers; check them on a Netlify deploy.
- A route that needs request-time behaviour must remember to opt out; without
  `prerender = false` static output bakes its build-time response.
- The deploy still needs the SSR function for the on-demand routes, so ADR 007's
  single-filesystem constraint on the build output stands.
