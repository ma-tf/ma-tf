# ADR 016: Wide-Event Logging

## Context

`/ask` and `/mcp` call two paid providers: a TypeSafe judgment and an OpenAI
completion. When either failed, the failure was swallowed. The stream mapped a
rejected step to a generic `INTERNAL_ERROR` document and the MCP tool returned
`failureResponses.INTERNAL_ERROR`, both without recording why. The only logging
in the codebase was three ad-hoc `console.warn` strings, so a provider outage
was invisible unless a client reported it, and there was no way to attribute
spend, latency or failure to a single request.

## Decision

One wide event per backend request, carried by `AsyncLocalStorage` and written as
one JSON line when the request finishes. The outermost middleware in the request
pipeline opens the event and logs it after the response. API paths are always
emitted; non-API paths are emitted only when the response status is at or above 400. A streaming response defers emission until its body has been consumed, so
the stream only enriches the event. See [logging.md](../logging.md).

Each stage enriches the event instead of logging on its own: the rate limiter
records a `429` or a fail-open fallback under `degraded`, the paid providers
record their durations and token counts, and a provider error is captured on
the event before the generic failure document is returned.

Redaction is by construction: the visitor's question and the generated answer
are never fields, only their lengths and counts, and no client IP is logged. The
client IP feeds only the salted hash that keys the rate limiter.

The emitted object uses snake_case keys because the line is a wire format read
by an operator and a log drain, not an internal TypeScript type.

Retention is decided in `log` itself, which currently keeps every event. Tail
sampling, if added, belongs there: always keep errors and slow requests, sample
the rest.

## Consequences

### Positive

- Every API request and every non-API failure produces one correlated JSON line
  with `request_id`, path, status and duration, plus an outcome when a stage set
  one.
- Provider failures are recorded with `error.message` and `error.stack` even
  though the client still receives a generic failure document.
- The two cost-bearing stages are timed and token-counted, so spend can be
  attributed to a request.
- A rate-limited request is visible as a `429` status code, without the limiter
  threading a decision through the logging layer.
- Retention policy lives in one function, `log`.

### Negative

- Every non-API `4xx` now emits, so bot 404 scanning becomes visible as log
  volume rather than staying silent.
- A streaming event is only emitted if the stream body is consumed; an abandoned
  stream leaves no line.
- The streaming path assumes the stream is built inside the request scope: the
  event is captured there and passed explicitly, so the counts do not depend on
  the async context surviving into the generator.
- No sampling is active, so every request is a line and retention is unbounded
  by the logger itself.
- The snake_case shape is a compatibility surface: renaming or dropping a field
  breaks downstream queries.
