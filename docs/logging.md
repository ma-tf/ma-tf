# Logging

One wide event per backend request, written once as one JSON line when the
request finishes ([ADR 016](adr/016-wide-event-logging.md)).

## Emission

- **API paths always emit.** `/ask` and `/mcp` are the cost-bearing surfaces,
  so every request is recorded whether it succeeds or fails.
- **Non-API paths emit on failure only** (status 400 and above), so bot 404
  scanning shows up as log volume.
- **A streaming `/ask` response is emitted when its body ends**, consumed or
  cancelled; a body that is never consumed is never logged. The stream's own
  `finally` only enriches the event; it never logs.

`enrich`, `captureError`, `degrade` and `deferEmission` are no-ops outside a
`runWith`, so a callee can enrich unconditionally. Code that runs after the
request scope has closed, such as the SSE stream, must pass the event
explicitly. A request that limps on through a fallback is a degradation
(`degrade`), not an `error`.

## Enrichment

Stages enrich the event rather than logging, so a decision such as the rate
limiter's need not be threaded through the logging layer. `outcome` is set only
by the stage that decides it and is absent when no stage classified the
request.

## Retention

No sampling is active. When volume demands it, tail sampling belongs in `log`
(`log.ts`): always keep errors and slow requests, sample the rest. Nothing else
needs to change, because the event is already complete when the decision is
made.

## Redaction

The event is a wire format, so record shapes and sizes, never content:

- The visitor's question and the generated answer are never logged; only their
  lengths.
- Source content is never logged; only counts and `top_relevance`.
- No client IP is logged. `clientIp` feeds only the salted hash that keys the
  rate-limit counter; the event carries the limit name and decision.
- Provider errors are logged with `error.message` and `error.stack` because they
  are needed to diagnose a swallowed failure.
