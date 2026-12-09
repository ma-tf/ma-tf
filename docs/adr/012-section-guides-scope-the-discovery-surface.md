# ADR 012: Section Guides Scope the Discovery Surface by Area

## Context

`llms.txt` is the site's single agent guide, and
[ADR 008](008-single-discovery-module.md) gave the discovery surface one home in
`src/features/discovery/`. The guide serves a small site well, but it describes
every area at once: the writing, the professional profile, and the
machine-readable surface. An agent that needs only one of those areas reads the
whole guide and, for full text, the entire `/llms-full.txt` archive.

The optional `is-agentic` check "Modular llms.txt per product area" recommends
per-section `llms.txt` files so an agent can fetch scoped context for the area
it is working in.

## Decision

Each area of the site publishes its own section guide at `<area>/llms.txt` — the
writing, the professional profile, the machine-readable surface and the API —
and each guide is a first-class catalogue entry with no `rel`. Section guides
therefore appear in the OpenAPI document, the ARD catalogue and the developers
page, but stay out of the per-response `Link` header, as `/llms-full.txt` and
`/rss.xml` already do. Root `/llms.txt` lists each guide once.

## Consequences

### Positive

- An agent working in one area fetches a short, focused index instead of the
  whole site or the whole archive.
- The guides are catalogue entries, so OpenAPI, the ARD catalogue, the developers
  page and the tests follow without restating anything.
- The root guide remains the single place an agent discovers them.

### Negative

- The discovery surface grows by one resource and one route shim per area.
- The blog guide restates post metadata that `llms-full.txt` already carries; it
  is an index, not a replacement.
- Editorial copy for the guides is a literal in the builder, as ADR 008 allows
  for the root guide.
