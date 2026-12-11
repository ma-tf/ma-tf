# ADR 008: One Discovery Module Owns the Machine-Readable Surface

## Context

The site publishes a machine-readable surface for agents and clients, and it grew
one commit at a time: markdown negotiation in the middleware, resource metadata in
`resource-catalog.ts`, then OpenAPI, the API catalogue (RFC 9727), the ARD
catalogue, `llms.txt`, `llms-full.txt`, `robots.txt`, `sitemap.xml` and RSS, each
added independently.

Only four consumers read the shared resource list. The rest restated the same
facts in their own literals: the ARD catalogue hand-wrote a subset of the
resources, `public/llms.txt` and `public/robots.txt` hard-coded page lists and
URLs, and the RFC 9457 problem shapes were defined twice. These duplicate
representations could drift without a failing check, and they already had. Each
new discovery file raised the surface again with no shared model to anchor it.

The `is-agentic` CLI scores the live site's agent readiness, and several of its
checks map directly to this surface — agent-friendly 404s, markdown content
negotiation, and the presence of discovery documents — so the surface is not
only internally consumed but externally scored.

## Decision

The discovery surface is a single feature, `src/features/discovery/`, built on
one catalogue model. Every resource is described once there, and every discovery
document — OpenAPI, the API and ARD catalogues, `llms.txt`, `robots.txt`, the
sitemap — together with negotiation and the problem model is derived from it by
pure builders.

Astro requires routes under `src/pages/` and middleware at `src/middleware.ts`, so
those files remain, as thin shims that import the feature and hold no data.
`public/llms.txt` and `public/robots.txt` are removed and served by generated
routes, so their URLs derive from the catalogue.

Editorial copy is not derived per-resource: the `llms.txt` prose and the
`robots.txt` content-signal policy stay as literals inside their builders.

Each area publishes a section guide at `<area>/llms.txt` as a catalogue entry
with no `rel`, so it reaches OpenAPI, the ARD catalogue and the developers page
but not the `Link` header; root `/llms.txt` lists each once. The professional
profile's guide is flag-injected from `src/features/cv/cv-guide.ts`
([ADR 037](037-flag-gated-routes-are-injected.md)).

## Consequences

### Positive

- One place to add, edit, or remove a discovery resource; every catalogue and the
  homepage `Link` header follow.
- The ARD catalogue covers every resource rather than a hand-written subset, and
  the problem shapes can no longer drift from the OpenAPI document.
- New work in this area has an obvious home instead of re-stating titles and
  descriptions.
- Imports move to the `@features` alias, so the `.well-known` routes use a
  tsconfig path alias as the linter requires.
- The builders are pure functions and can be tested without a running server.
- A single coherent model keeps the inputs to the `is-agentic` score aligned;
  `npx is-agentic m4t.tf` can validate the deployed surface end to end.

### Negative

- Route files still exist as shims; a feature cannot own routing in Astro.
- Editing `llms.txt` prose means editing the module, not a static file.
- The surface is now one module, so a defect there can affect several endpoints at
  once.
