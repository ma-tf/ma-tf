# ADR 016: Wide-Event Logging

## Context

`/ask` and `/mcp` call two paid providers: a TypeSafe judgment and an OpenAI
completion. When either failed, the failure was swallowed behind a generic
`INTERNAL_ERROR` without recording why. The only logging was three ad-hoc
`console.warn` strings, so a provider outage was invisible unless a client
reported it, and spend, latency or failure could not be attributed to a request.

## Decision

One wide event per backend request, carried by `AsyncLocalStorage` and written as
one JSON line when the request finishes. Each stage enriches the event instead of
logging on its own: the rate limiter, the paid providers and any captured
provider error all land on the same line. Emission, streaming and retention are
described in [logging](../logging.md).

Redaction is by construction: the visitor's question and the generated answer
are never fields, only their lengths and counts, and no client IP is logged. The
client IP feeds only the salted hash that keys the rate limiter.

The emitted object uses snake_case keys because the line is a wire format read
by an operator and a log drain, not an internal TypeScript type.

## Consequences

### Positive

- Every API request and every non-API failure produces one correlated JSON line
  with `request_id`, path, status and duration.
- Provider failures are recorded with `error.message` and `error.stack` even
  though the client still receives a generic failure document.
- The two cost-bearing stages are timed and token-counted, so spend can be
  attributed to a request.
- Content cannot leak into the logs by accident, because it has no field to
  land in.

### Negative

- Diagnosing an answer means reproducing the question; the log holds its shape,
  not its text.
- The snake_case shape is a compatibility surface: renaming or dropping a field
  breaks downstream queries.
