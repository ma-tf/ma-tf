# Lint

## Lint speed

WSL2 timings are noisy: compare `vp run lint:bench` medians and never bench two
lints at once. For per-rule timings run
`vp lint --format=default --debug=timings`; without `--format=default` the
timings table is omitted, and `--debug=timings` cannot be combined with other
`--debug` options. Collecting timings slows the run, so read it as a relative
breakdown.

## Astro files

Shadcn's class rules are off for `.astro` files because Oxlint parses only the
frontmatter and `<script>` blocks, never the markup, so they cannot find
anything there. The Tailwind rules read astro markup from disk for the same
reason.

## Greeting textures

`src/features/greeting/**` extends the `no-arbitrary-values` allow list with
`bg-[*`, `bg-size-[*`, `object-[*`, `[mask-image:*` and `text-[*`: its dot,
grid and gradient textures, the grid's diagonal mask and the 4px decorative
fragments have no utility alternative.

## Documentation budget

`docs/vite-plus.md` is exempt from `docs/max-chars` because the toolchain
regenerates it. Split a file that outgrows the cap rather than raising it.

The rule reads the files off disk from its own lint pass, so its errors report
from `scripts/linter-rules/docs.mjs`, and it fires only on a full-repo
`vp check` or `vp lint`, not on a scoped run over a subset of paths.

## Class composition

`classes/no-class-interpolation` exists because interpolated classes are
invisible to the Tailwind scanner and the shadcn rules.

## Single-use helpers

The repo keeps zero `functions/no-single-use-helper` warnings. Passing a
function by name, such as `onClick={handler}`, is not a call.

## Static quality gate

- Fix the breach sections (Dead Code, Complexity), not the closing hint: the
  final "start with …" line names an advisory refactoring target, which can
  differ from the actual breaches.
- CRAP scores are estimated from export references; pass
  `--coverage <coverage-final.json>` for exact scores.
- For per-function detail, use the fallow MCP `check_health` and
  `inspect_target` tools, or
  `fallow health --complexity --complexity-breakdown --format json --quiet`.
