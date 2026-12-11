# ADR 016: Wide-Event Logging

## Context

`/ask` and `/mcp` call two paid providers: a TypeSafe judgment and an OpenAI
completion. When either failed, the failure was swallowed behind a generic
`INTERNAL_ERROR` without recording why. The only logging was three ad-hoc
`console.warn` strings, so a provider outage was invisible unless a client
reported it, and spend, latency or failure could not be attributed to a request.

## Decision

One wide event per backend request, carried by `AsyncLocalStorage` and written
as one JSON line when the request finishes. The emitted object uses snake_case
keys because the line is a wire format read by an operator and a log drain, not
an internal TypeScript type.

### Emission

- **API paths always emit.** `/ask` and `/mcp` are the cost-bearing surfaces,
  so every request is recorded whether it succeeds or fails.
- **Non-API paths emit on failure only** (status 400 and above), so bot 404
  scanning shows up as log volume.
- **A streaming `/ask` response is emitted when its body ends**, consumed or
  cancelled; a body that is never consumed is never logged. The stream's own
  `finally` only enriches the event; it never logs.

### Enrichment

Stages enrich the event rather than logging, so a decision such as the rate
limiter's need not be threaded through the logging layer. `outcome` is set only
by the stage that decides it and is absent when no stage classified the
request. A request that limps on through a fallback is a degradation
(`degrade`), not an `error`.

`enrich`, `captureError`, `degrade` and `deferEmission` are no-ops outside a
`runWith`, so a callee can enrich unconditionally. Code that runs after the
request scope has closed, such as the SSE stream, must pass the event
explicitly.

### Redaction

Redaction is by construction: record shapes and sizes, never content.

- The visitor's question and the generated answer are never fields; only their
  lengths.
- Source content is never logged; only counts and `top_relevance`.
- No client IP is logged. `clientIp` feeds only the salted hash that keys the
  rate-limit counter; the event carries the limit name and decision.
- Provider errors are logged with `error.message` and `error.stack` because they
  are needed to diagnose a swallowed failure.

### Retention

No sampling is active. When volume demands it, tail sampling belongs in `log`
(`log.ts`): always keep errors and slow requests, sample the rest. Nothing else
needs to change, because the event is already complete when the decision is
made.

## Consequences

- Provider failures are recorded even though the client still receives a
  generic failure document, and the two cost-bearing stages are timed and
  token-counted, so spend can be attributed to a request.
- Content cannot leak into the logs by accident, because it has no field to
  land in. Diagnosing an answer means reproducing the question.
- The snake_case shape is a compatibility surface: renaming or dropping a field
  breaks downstream queries.
