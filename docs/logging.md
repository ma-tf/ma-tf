# Logging

One wide event per backend request, written once as one JSON line when the
request finishes ([ADR 016](adr/016-wide-event-logging.md)). The line is the
unit an operator reads. The vocabulary matches [GLOSSARY.md](GLOSSARY.md).

## Emission

The outermost middleware in the request pipeline opens the event and logs it
after the response.

- **API paths always emit.** `/ask` and `/mcp` are the cost-bearing surfaces,
  so every request is recorded whether it succeeds or fails.
- **Non-API paths emit on failure only** (status 400 and above). A successful
  page, asset or discovery resource is not logged. Bot 404 scanning therefore
  shows up as log volume.
- **A deferred response is emitted when its body ends.** A streaming `/ask`
  response calls `deferEmission()`; the middleware wraps the body and logs once
  it is consumed or cancelled. A body that is never consumed is never logged.
  The stream's own `finally` only enriches the event; it never logs.

`enrich`, `captureError`, `degrade` and `deferEmission` are no-ops outside a
`runWith`, so a callee can enrich unconditionally. Code that runs after the
request scope has closed, such as the SSE stream, must pass the event
explicitly. A request that limps on through a fallback is a degradation
(`degrade`), not an `error`.

## Enrichment

Stages enrich the event rather than logging:

- The rate limiter records a `429` status, or a fail-open fallback under
  `degraded`, without threading its decision through the logging layer.
- The paid providers record their durations and token counts.
- A provider error is captured on the event before the generic failure document
  is returned.

`outcome` is set only by the stage that decides it and is absent when no stage
classified the request; `aborted` is a stream that ended without a terminal
event.

## Retention

`log` in `log.ts` keeps every event it is handed, so no sampling is active and
retention is unbounded by the logger itself. When volume demands it, tail
sampling belongs there: always keep errors and slow requests, sample the rest. Nothing else needs to change, because the event
is already complete when the decision is made.

Netlify captures function stdout in its function logs, and a log drain can
forward those lines to a queryable store. `environment`, `deploy_id` and
`commit_ref` come from Netlify's build environment (`CONTEXT`, `DEPLOY_ID`,
`COMMIT_REF`), so a line can be attributed to a deploy.

## Redaction

The event is a wire format, so record shapes and sizes, never content:

- The visitor's question and the generated answer are never logged; only their
  lengths.
- Source content is never logged; only counts and `top_relevance`.
- No client IP is logged. `clientIp` feeds only the salted hash that keys the
  rate-limit counter; the event carries the limit name and decision.
- Provider errors are logged with `error.message` and `error.stack` because they
  are needed to diagnose a swallowed failure.
