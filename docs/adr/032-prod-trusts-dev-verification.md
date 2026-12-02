# ADR 032: Prod Trusts Dev Verification for the Tagged Commit

## Context

A release is a `v*` tag on a commit that has already been pushed to `master`.
The dev workflow had run `check:ask-corpus`, `vp check`, `vpx fallow` and
`vp test` on that commit, and the production workflow ran them all again before
building. Both workflows also installed Playwright's Chromium with its system
dependencies, which took 20–50 seconds, only so that
`scripts/generate-cv-pdf.mts` could print `/cv` to `public/cv.pdf`. Dev took
about two minutes and Prod about two and a quarter.

## Decision

The production workflow no longer runs the static checks or the test suite.
It builds and deploys without looking for a dev run on the same SHA; confirming
that Dev passed before tagging is up to whoever tags. Prod first waited for a
passing dev run, but on 2 December 2026 GitHub's run search by commit kept
returning nothing for a commit Dev had passed twice, so the step was removed.

The dev workflow runs its checks and its build as parallel jobs. It deploys
nothing, so [ADR 007](007-ssr-function-build-output-must-not-be-dereferenced.md)
does not apply to it. Prod still builds and deploys in one job.

In CI the CV PDF is printed with the Google Chrome preinstalled on GitHub's
Ubuntu runners (`channel: "chrome"`), so no browser is downloaded. Locally the
script keeps Playwright's bundled Chromium.

`public/cv.pdf` is cached with `actions/cache`. The key hashes `src/**`,
`public/**` (without the PDF), `scripts/**`, the Astro, TypeScript and package
configuration and the lockfile, plus the `PUBLIC_*` variables. On a hit the
build sets `CV_PDF_CACHE_HIT=true` and the script reuses the file instead of
starting a dev server. A tag reads caches saved on `master`, so Prod normally
reuses the PDF Dev printed for the same commit.

## Consequences

### Positive

- Prod skips the checks, the browser install and the CV render, roughly a
  minute per release.
- Dev finishes when the slower of its two jobs does.
- A fault in GitHub's run search cannot hold up a release.

### Negative

- A tag on a commit that failed Dev, or never ran it, reaches production if it
  builds.
- The cache key is deliberately broad: any change under `src/` re-renders the
  PDF. A narrower key would risk shipping a stale CV.
- The CV PDF in CI follows the runner image's Chrome version rather than the
  pinned Playwright build.
- Each dev job sets up the toolchain separately, so Dev uses more runner
  minutes than before.
