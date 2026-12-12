# ADR 037: Flag-Gated Routes Are Injected, Not Kept in `src/pages`

## Context

`PUBLIC_PRIVACY_MODE` must remove the CV from the served site: `/cv`,
`/cv/llms.txt` and `/cv.pdf` should answer with a real 404, not an empty page.
The site builds with `output: "static"` (see
[ADR 026](026-static-output-with-server-opt-outs.md)), so every file in
`src/pages` is prerendered. A prerendered page cannot return a 404 status; at
best it renders an empty page with a 200. Opting the page out of prerendering
to answer 404 at request time would move a static page into the SSR function
for every visitor, whichever way the flag is set.

## Decision

- A route that exists only while a flag allows it lives in its feature folder,
  not in `src/pages`, and an Astro integration registers it with
  `injectRoute` during `astro:config:setup`.
- The CV's page and guide live in `src/features/cv/` as `cv-page.astro` and
  `cv-guide.ts`; `cvRoutes` in `src/features/cv/routes.ts` injects them unless
  privacy mode is on. Without the route, a request falls through to the
  on-demand 404 page.
- The integration runs in Node before Vite resolves `import.meta.env`, so it
  reads its flag through `flagAtSetup` in `src/lib/server/node-flags.ts`, which
  applies Vite's `loadEnv` for the command's mode. The CV PDF script uses
  `flagIn` from the same module, given the mode by the package script that runs
  it.
- The MCP server page is injected the same way, by `mcpRoutes` in
  `src/features/mcp/routes.ts`, while `PUBLIC_ASK_ENABLED` is on.
- Routes that need a server (`/ask`, `/mcp`, `/api/hits`, `/api/presence`,
  `/.well-known/mcp`) live in their feature folders too. `serverRoutes` in
  `src/lib/server/server-routes.ts` injects them only when the API is
  same-origin; the static target (`astro.config.neocities.mjs`) has no adapter
  and no such routes, and calls them on `https://m4t.tf` instead, so its
  discovery documents name them by absolute URL. `/mcp-catalogue.json` is
  injected only under `astro dev`.
- Code that links to the route takes its absence from the page inventory or the
  discovery catalogue where it can, and from `src/lib/cv.ts` otherwise.

## Considered Options

- **Keep the page in `src/pages` and render nothing under the flag.** Rejected:
  the route would still answer 200 and appear in the build output.
- **`prerender = false` with a flag check.** Rejected: the CV would be
  rendered per request even with the flag off.
- **Delete the built files after the build.** Rejected: the sitemap, the
  discovery documents and the client bundles would still be built with them.

## Consequences

### Positive

- The flag removes the route from the build itself, so the static output and
  the 404 agree with the rest of the site.
- With the flag off, the page is prerendered exactly as before.

### Negative

- Page modules outside `src/pages` break the page-structure rule in
  [pages](../pages.md); a reader has to know to look in the integration.
- Each flag is read in two places: `src/lib/feature-flags.ts` for bundled code
  and `src/lib/server/node-flags.ts` for Node. Both must keep the same rule,
  `=== "true"`.
- `astro dev` must be restarted for a flag change to add or remove the route.

## Applied To

- `src/features/cv/`
- `src/features/mcp/`
- `src/lib/server/node-flags.ts`
- `src/lib/server/server-routes.ts`
- `astro.config.mjs`
- `scripts/generate-cv-pdf.mts`
- `package.json`
