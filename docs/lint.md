# Lint

The linter, the static quality gate, and the size budget for the markdown files
agents read. See [testing.md](testing.md) for the test suite and
[vite-plus.md](vite-plus.md) for the toolchain.

## Lint speed

`vp run lint:bench` times `vp lint` (default 5 runs) and reports min, median and
max wall time. `--runs=<n>` changes the sample size; repeatable `--file=<path>`
flags bench a scoped run instead of the whole repo. WSL2 timings are noisy, so
compare medians and never bench two lints at once.

Per-rule timings, including JavaScript plugin rules:

```sh
vp lint --format=default --debug=timings
```

`--format=default` is required; without it the summary and the timings table are
omitted, and `--debug=timings` cannot be combined with other `--debug` options.
The table lists rule, time, relative share, calls and source (`native`,
`type-aware`, `js-plugin`), followed by a `JS plugin runtime` summary. Collecting
timings slows the run, so read it as a relative breakdown.

Shadcn's class rules are off for `.astro` files: Oxlint parses only the
frontmatter and `<script>` blocks, never the markup, so those rules cannot find
anything there. The Tailwind rules still read astro markup from disk for the
same reason.

## Documentation budget

`docs/max-chars` caps every markdown file agents read at 5000 characters:
`docs/**/*.md`, plus `AGENTS.md` and `README.md`. The number is the rule's
`limit` option in `vite.config.ts`. `docs/vite-plus.md` is exempt because the
toolchain regenerates it. Split a file that outgrows the cap.

The rule reads those files off disk from its own lint pass, so its errors report
from `scripts/linter-rules/docs.mjs`, and it fires only on a full-repo
`vp check` or `vp lint`, not on a scoped run over a subset of paths.

## Class composition

`classes/no-class-interpolation` rejects template literals and `+`
concatenation inside `className` (`.tsx`) and `class` / `class:list`
(`.astro`). Classes built that way are invisible to the Tailwind scanner and
the shadcn rules, so each class must be a complete string: compose conditional
classes with `cn()` (the `cn` package) in TSX, and with `class:list` in Astro.
Static templates, bare variables and `class:list` arrays remain allowed.

## Single-use helpers

`functions/no-single-use-helper` warns when a function that isn't exported is
called from exactly one place. Recursive calls, PascalCase components and
`use*` hooks don't count, and neither does passing the function by name, such
as `onClick={handler}`. It is a warning, not an error: a helper that names an
expression (`easeOut`, `separatesHeading`) often reads better than the inlined
form, so inline only where the name adds nothing. The optional
`maxStatements` option limits it to helpers with bodies of that size or
smaller.

## Static quality gate

`vpx fallow` exits 0 when clean and 1 on findings. The pre-push hook
runs the full `vpx fallow`.

- Fix the breach sections (Dead Code, Complexity), not the closing hint:
  the final "start with …" line names an advisory refactoring target,
  which can differ from the actual breaches.
- CRAP scores are estimated from export references; pass
  `--coverage <coverage-final.json>` for exact scores.
- For per-function detail, use the fallow MCP `check_health` and
  `inspect_target` tools, or
  `fallow health --complexity --complexity-breakdown --format json --quiet`.
