# ADR 014: The Ask Endpoint Meters Requests Per Client

## Context

`/ask` is the only endpoint that spends money per request: a TypeSafe judgment
over the whole published corpus and, unless the caller asked for a list, an
OpenAI completion. It is unauthenticated by design, so one client could drive
that cost without limit.

[ADR 013](013-api-endpoints-bypass-the-discovery-middleware.md) left the endpoint
to publish its own policy. Every other surface is unmetered and publishes no
rate-limit headers, and several documents state that those surfaces never
return `429`.

## Decision

`POST /ask` is metered per client at 20 requests per 60 seconds, checked before
routing. Past that the middleware returns `429` with `Retry-After` and the ask
bucket's `RateLimit-*` values, and no NLWeb document: the specification scopes
rate limiting to the transport layer and names a `429` with `Retry-After` as the
mechanism. Only an enforced limit publishes `RateLimit-*`.

The counter lives in a Netlify Blobs store keyed by `sha256(salt + client IP)`,
so no address is persisted. The client IP is Cloudflare's `CF-Connecting-IP`
when present, because behind the proxy Netlify's connection address is a
Cloudflare edge. The store uses strong consistency, since the default eventual
consistency can lag the 60-second window.

The counter is best-effort, since Blobs has no conditional write, and the check
fails open on local development, a missing client IP, a missing salt, or any
store error.

## Consequences

### Positive

- One client can no longer drive unbounded provider spending through an
  unauthenticated endpoint.
- No addresses are stored, and a client is counted consistently across
  serverless instances.
- The check runs before the endpoint, so a new metered endpoint cannot forget it.

### Negative

- Concurrent bursts can undercount, a missing `RATE_LIMIT_SALT` disables the
  limit (a warning is logged), and fixed windows admit a boundary burst of up to
  twice the quota.
- The limit is per IP, so it is a cost guard rather than access control.
- An endpoint that is switched off is metered before its route can answer, so an
  over-limit request gets `429` rather than `404`.
- The documents claiming the site never returns `429` needed a carve-out for
  `/ask`.
