# ADR 007: SSR Function Build Output Must Not Be Dereferenced

## Context

The site builds with `output: "static"`, and the routes that opt out of prerendering
([ADR 026](026-static-output-with-server-opt-outs.md)) are served by a single SSR function that
the Netlify adapter writes to `.netlify/v1/functions/ssr/`.

The adapter traces that function's dependencies with `@vercel/nft` and copies them into place. On a
pnpm install the copy preserves pnpm's symlinked layout: direct dependencies are materialised at
`node_modules/<package>`, while transitive dependencies exist only under `node_modules/.pnpm/…` and
are reached through symlinks inside each package's own `node_modules`. Both the adapter and
Netlify's packaging (`zip-it-and-ship-it`) deliberately preserve those links.

`actions/upload-artifact` does not. It dereferences symlinks, so an artifact restored on another
runner has none, the transitive dependencies are unreachable from the flattened top-level paths,
and the function fails at import time. The failure surfaces as an empty HTTP 500 on every SSR
route with only a bootstrap `ERR_MODULE_NOT_FOUND`. Releases v0.0.15 through v0.0.17 were deployed
in this state.

## Decision

The Astro Netlify SSR function must stay on one filesystem from build to deploy.

The production workflow builds and deploys in a single job on a single runner, and `.netlify/` must
never pass through `actions/upload-artifact` or `actions/download-artifact`. A job boundary is an
artifact boundary, so splitting the workflow into `build` and `deploy` jobs joined by `needs:`
breaks the same constraint. If build output must ever move between runners or be archived, use
`tar`, which preserves symlinks.

The deploy is also smoke-tested. A successful `netlify deploy` only means the upload was accepted,
so the production workflow requests the site and fails on anything other than HTTP 200.

## Consequences

- The smoke test turns a silent production outage into a failed workflow.
- A deploy is produced by the environment that built it. The static checks and tests run in the
  dev workflow on the same commit; see [testing](../testing.md).
- A tagged commit is built twice: once by the dev workflow on `master`, once by the production
  workflow on the tag. Any build setup shared by the two workflows is repeated, because factoring
  it into a reusable workflow would introduce the job boundary this ADR forbids.
- A previously built artifact cannot be re-deployed without rebuilding.
