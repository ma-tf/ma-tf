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
It builds, then waits up to ten minutes for a successful dev workflow run on the
same SHA, and deploys only once one exists. A failed or cancelled dev run, or
none at all, fails the release before `netlify deploy`. Building and waiting
overlap, so a tag pushed straight after `master` does not wait twice.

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
- A tag on a commit that never passed Dev cannot reach production.

### Negative

- Prod depends on the GitHub API and the `actions: read` permission to find
  the dev run.
- Dev cancels superseded runs, so tagging a commit after `master` has moved on
  fails the release. Re-run Dev for that commit, or tag the newer one.
- The cache key is deliberately broad: any change under `src/` re-renders the
  PDF. A narrower key would risk shipping a stale CV.
- The CV PDF in CI follows the runner image's Chrome version rather than the
  pinned Playwright build.
- Each dev job sets up the toolchain separately, so Dev uses more runner
  minutes than before.
