# Secrets

Doppler holds every secret and every `PUBLIC_*` flag, in the `ma-tf` project;
[ADR 033](adr/033-doppler-holds-secrets-and-config.md) records why.

Betterleaks scans staged content in `.vite-hooks/pre-commit`. Install the pinned
version with `go install github.com/betterleaks/betterleaks@v1.9.0`.
`git commit --no-verify` bypasses it, so it is a guardrail, not enforcement.

## Configs

| Config       | Read by                                | Holds                                                        |
| ------------ | -------------------------------------- | ------------------------------------------------------------ |
| `dev`        | `doppler run` on your machine          | `OPENAI_API_KEY`, `TYPESAFE_API_KEY`, flags                  |
| `stg`        | the `dev.yml` build                    | flags                                                        |
| `prd`        | Netlify functions, via the integration | the ask keys, `RATE_LIMIT_SALT`, flags                       |
| `prd_deploy` | `prod.yml`                             | everything in `prd`, `NETLIFY_AUTH_TOKEN`, `NETLIFY_SITE_ID` |

`prd_deploy` is a branch of `prd`, so the deploy credentials never reach the
function runtime.

## Local

Run `doppler login` once per machine and `doppler setup` once per checkout.
`setup` scopes the checkout to `dev`; choose `dev_personal` instead to override
values for yourself alone.

The ask keys are read at runtime, so a build needs none: `vp run build` builds
with every flag off, and `doppler run -- vp run build` builds with yours. For
any other command, `doppler run -- <command>`.

`vp run check:ask-corpus` needs no secrets, but regenerating the corpus renders
pages from a running dev server and needs the ask keys: run it under
`doppler run`, or it fails with `TYPESAFE_API_KEY is missing`.

Flags live in Doppler, not `.env`. `.env` stays gitignored so a stray one
cannot be committed.

## Flags

`src/lib/feature-flags.ts` reads each flag; a flag is on only when it is `true`.
The exception is Node code that runs before Vite: `privacyModeIn` in
`src/features/cv/routes.ts` reads `PUBLIC_PRIVACY_MODE` for the CV route
integration and the CV PDF script.

- `PUBLIC_ASK_ENABLED` serves `/ask`, `/mcp` and their discovery entries.
- `PUBLIC_PRIVACY_MODE` shows the owner's `shortName` from
  `src/content/profile.json` wherever the full `name` would appear. Code reads
  the name from `src/lib/owner.ts`, never from the profile directly. The Ask
  corpus and MCP catalogue are always generated with the full name, and
  `withOwnerNameIn` shortens them when served. The CV PDF follows the flag.
  It also removes the CV page, its guide and its PDF
  ([ADR 037](adr/037-flag-gated-routes-are-injected.md)); `src/lib/cv.ts`
  drops CV links from the served corpus and catalogue.

## CI

`DOPPLER_TOKEN` is a read-only service token. The repository-level token reads
`stg`; the `production` environment's token reads `prd_deploy` and shadows it in
`prod.yml`. The build step receives only the `PUBLIC_*` values, which also key
the CV PDF cache.

## Netlify

Doppler's Netlify integration syncs `prd` into the site's environment. It is
configured in the Doppler dashboard, not in this repository. Change values in
Doppler, not in Netlify's UI. Functions read a changed value only after the next
deploy, so a rotation takes effect on the next release.

Assets are published through the Cloudflare dashboard, so no R2 credentials are
needed.
