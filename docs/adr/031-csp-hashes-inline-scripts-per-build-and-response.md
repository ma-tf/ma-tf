# ADR 031: The CSP Hashes Inline Scripts per Build and per Response

## Context

The site sent no Content Security Policy, its largest gap on the MDN HTTP
Observatory. A policy earns the full score only if `script-src` holds no
`'unsafe-inline'` or `'unsafe-eval'`, yet every page carries inline scripts:
the pre-paint theme and visited-pages scripts in `Layout.astro` and the
scripts Astro emits to load islands. Their text changes with the source and
with every Astro upgrade.

Astro's own `security.csp` was considered and rejected: it does not support
`<ClientRouter />`, which keeps the music playing
([ADR 027](027-client-router-keeps-the-music-playing.md)), nor Shiki, which
highlights the posts.

## Decision

`src/lib/server/content-security-policy.ts` holds the policy and the hashing.
It has no Astro or alias imports, so `astro.config.mjs` can load it. Each
executable inline script is hashed (`sha256`) and allowed by its hash; data
blocks such as JSON-LD and scripts loaded by `src` are skipped.

- **Prerendered pages.** In `astro:build:done` the `static-homepage`
  integration reads every built `.html` file, unions their hashes and adds the
  policy to the `/*` block of the built `_headers` file. One site-wide policy
  covers every page, so a client-router swap never meets a script the policy
  does not name. The build fails if `_headers` has no `/*` block.
- **On-demand pages.** `securityMiddleware` hashes the inline scripts of each
  `text/html` response it serves and sets the policy from them. Other
  responses, including streams, are passed through unread. Such a policy names
  only that page's scripts, so `Layout.astro` renders `<ClientRouter />` only
  when `Astro.isPrerendered`: navigations to and from the 404 and 500 pages are
  full loads, and each document keeps a policy that covers its own scripts.

`script-src` allows `'wasm-unsafe-eval'`. The site compiles no WebAssembly,
but some browser extensions do inside the page and log a violation on every
load. The keyword permits WebAssembly compilation only, not JavaScript `eval`.
The Mux player loads Google's Cast SDK in Chrome, so `script-src` allows the
three `www.gstatic.com` paths it loads from, not the whole host.

Styles keep `'unsafe-inline'`: the built pages carry about 1,700 `style`
attributes (icon origins, chrome variables, Shiki tokens) that no hash can
cover. `default-src 'none'` is deferred until they are gone.

The header ships as `Content-Security-Policy-Report-Only` first. Switching
`cspHeaderName` to `Content-Security-Policy` enforces it once a deploy shows no
violations. A local run serving `dist/` with the policy enforced logged none.

## Consequences

### Positive

- Scripts are held to their exact text with no hand-kept hash list; a changed
  script or an Astro upgrade is picked up by the next build.
- The policy is defined once and reaches static files and function responses
  alike.

### Negative

- A new third-party origin must be added to the policy, or it is reported, and
  blocked once enforced.
- On-demand HTML responses are buffered to be hashed rather than streamed.
- The music restarts when a visitor leaves an error page.
- `'unsafe-inline'` for styles leaves style injection open and forgoes the
  `default-src 'none'` bonus.

## Applied To

- `src/lib/server/content-security-policy.ts`
- `src/lib/server/request-pipeline.ts`
- `src/features/discovery/static-homepage.ts`
- `astro.config.mjs`
