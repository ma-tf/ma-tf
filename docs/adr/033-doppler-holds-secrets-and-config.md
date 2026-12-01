# ADR 033: Doppler Holds Secrets and Config

## Context

Secrets and configuration lived in four places. Locally, secretspec resolved
the ask keys from `secrets.age`, an age-encrypted file committed to the
repository, and `.env` held the `PUBLIC_*` flags. Netlify's UI held the
production runtime secrets. GitHub held the build flags as repository and
environment variables, and the deploy credentials as environment secrets.

Each store was changed in its own way and the copies drifted: GitHub still held
R2 credentials and preview flags the code no longer reads. The `PUBLIC_*` block
was also duplicated across both workflows, a cost
[ADR 007](007-ssr-function-build-output-must-not-be-dereferenced.md) accepted.

## Decision

The Doppler project `ma-tf` is the single source of secrets and config:

- `dev` — local development: the ask keys and the flags. `doppler.yaml` points
  `doppler setup` at it.
- `stg` — the flags the dev workflow builds with.
- `prd` — the production runtime secrets and the flags. Doppler's Netlify
  integration syncs it into the site's environment.
- `prd_deploy` — a branch of `prd` that adds the Netlify deploy credentials, so
  they never reach the function runtime.

`vp run dev`, `vp run preview` and `vp run generate:ask-tags` run under
`doppler run`. `vp run build` does not: a build needs no secrets, and its flags
default to off.

CI holds one secret, `DOPPLER_TOKEN`: a read-only service token for `stg` at
repository level, shadowed in the `production` environment by one for
`prd_deploy`. A step exports only the `PUBLIC_*` values to the build and hashes
them into the CV PDF cache key
([ADR 032](032-prod-trusts-dev-verification.md)). The Netlify credentials are
loaded and masked only after the build, just before the deploy.

Agents read Doppler like any other CLI. secretspec's rule that an automated
caller must give a reason was not carried over.

Having `prod.yml` push the runtime secrets into Netlify at deploy time was
considered. It keeps the whole path in the repository, but gives CI write access
to Netlify's environment and duplicates what the integration already does.

## Consequences

### Positive

- A value changes in one place, and each environment's copy sits beside the
  others.
- The workflows no longer name the flags, so adding one needs no workflow
  change.
- The build step sees only public flags. The deploy credentials stay out of the
  build, the function runtime and the local dev server.

### Negative

- A third party now holds every secret; an outage or a compromise at Doppler
  reaches production.
- Agents are no longer asked for a reason before reading a secret: any process
  with the CLI login can. This was chosen deliberately.
- The Netlify sync is configured in Doppler's dashboard, not in the repository,
  so it is not reviewed in a diff. Functions see a changed value only after the
  next deploy.
- The published post on secretspec,
  `20261101-3-secrets-an-agent-has-to-ask-for`, describes the retired setup.
- `vp run dev` needs Doppler access. After a first fetch, `doppler run` falls
  back to its encrypted local copy when offline.
- `vp run build` on its own builds with every flag off; building with the local
  flags takes `doppler run -- vp run build`.
- The flag-loading step is repeated in both workflows, for the reason ADR 007
  gives.
