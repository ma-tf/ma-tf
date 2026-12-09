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

Flags live in Doppler, not `.env`. `.env` stays gitignored so a stray one
cannot be committed.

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
