# Secrets

Doppler holds every secret and every `PUBLIC_*` flag, in the `ma-tf` project;
[ADR 033](adr/033-doppler-holds-secrets-and-config.md) records why. Flags live
in Doppler, not `.env`; `.env` stays gitignored so a stray one cannot be
committed.

Betterleaks scans staged content in `.vite-hooks/pre-commit`. Install the pinned
version with `go install github.com/betterleaks/betterleaks@v1.9.0`.
`git commit --no-verify` bypasses it, so it is a guardrail, not enforcement.

## Configs

- `dev`: `doppler run` on your machine.
- `stg`: the `dev.yml` build.
- `prd`: Netlify functions, via the integration.
- `prd_deploy`: `prod.yml`. It is a branch of `prd` that adds the Netlify
  deploy credentials, so they never reach the function runtime.

## Local

Run `doppler login` once per machine and `doppler setup` once per checkout.
`setup` scopes the checkout to `dev`; choose `dev_personal` instead to override
values for yourself alone.

The ask keys are read at runtime, so a build needs none: `vp run build` builds
with every flag off, and `doppler run -- vp run build` builds with yours. For
any other command, `doppler run -- <command>`.

## Flags

A flag is on only when its value is exactly `true`. Vite code reads flags from
`src/lib/feature-flags.ts`; Node code that runs before Vite, the route
integrations and the CV PDF script, uses `src/lib/server/node-flags.ts` instead.

`PUBLIC_PRIVACY_MODE` traps:

- Read the owner's name from `src/lib/owner.ts`, never from
  `src/content/profile.json`, so the flag can swap in `shortName`.
- The Ask corpus and MCP catalogue are always generated with the full name;
  `withOwnerNameIn` shortens
  them when served, and `src/lib/cv.ts` drops CV links from them.
- The CV routes are injected only when the flag is off
  ([ADR 037](adr/037-flag-gated-routes-are-injected.md)).

## Cursor relay

`PUBLIC_LIVE_CURSORS` turns on live cursors. The relay Worker reads no flag;
its `ALLOWED_ORIGINS` is a var in `workers/cursors/wrangler.jsonc`. Its one
secret, `IP_HASH_SALT`, salts the address hash that caps sockets; without it
the relay refuses every upgrade. Doppler holds it in `prd` as
`CURSORS_IP_HASH_SALT`, and nothing syncs it: push it after a change with
`doppler run -c prd -- sh -c 'printf %s "$CURSORS_IP_HASH_SALT" | vpx wrangler secret put IP_HASH_SALT --config workers/cursors/wrangler.jsonc'`.
`vp run dev:cursors` passes dev values for both.

## CI

`DOPPLER_TOKEN` is a read-only service token. The repository-level token reads
`stg`; the `production` environment's token reads `prd_deploy` and shadows it in
`prod.yml`. The build step receives only the `PUBLIC_*` values, which also key
the CV PDF cache, so a flag change rebuilds the PDF.

`NEOCITIES_API_KEY` deploys the mirror. It belongs in `prd_deploy`, like the
Netlify credentials, so the `prd` sync never hands it to the function runtime.

## Netlify

Doppler's Netlify integration syncs `prd` into the site's environment. It is
configured in the Doppler dashboard, not in this repository. Change values in
Doppler, not in Netlify's UI. Functions read a changed value only after the next
deploy, so a rotation takes effect on the next release.

Doppler holds no R2 credentials: media is uploaded with your own Cloudflare
login ([ADR 039](adr/039-media-is-served-from-r2.md#uploading)).
