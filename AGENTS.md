# Agents

This project uses Astro for development and Vite+ for tooling.

- **`vp run dev`** — Astro dev server
- **`vp run build`** — Astro production build
- **`vp run preview`** — Preview the Astro build
- **`vp check --fix`** — Format and lint project
- **`vp test`** — Run the Vitest suite (Vite+ bundles Vitest; the dev and prod workflows run it)
- **`vpx astro dev stop`** — Stop the active dev server; only ever run this on a server you started yourself

## Required reading

These documents are binding. You MUST consult them before acting — they are not
optional background.

- You MUST consult [docs/vite-plus.md](docs/vite-plus.md) before running or
  changing anything in the Vite+ toolchain.
- You MUST consult [docs/adr/](docs/adr/) before making structural or
  architectural changes.
- You MUST consult [docs/testing.md](docs/testing.md) before running tests or
  smoke-testing, and [docs/lint.md](docs/lint.md) before changing the linter,
  the quality gate or the docs budget.
- You MUST consult [docs/verification.md](docs/verification.md) before settling
  a visual claim — source, test or running app.
  [scripts/probe.mts](scripts/probe.mts) is the geometry probe it documents.
- You MUST consult [docs/motion.md](docs/motion.md) before changing motion,
  parallax or scroll-reveal behaviour.
- You MUST consult [docs/pages.md](docs/pages.md) before adding or changing a
  page or feature component.
- You MUST use the domain vocabulary defined in [docs/GLOSSARY.md](docs/GLOSSARY.md).

## Conventions

- **Verify visual claims with the probe, not source reading alone.** When a claim
  needs measurement the source cannot give (alignment, overlap, viewport-relative
  sizing), state the prediction, then run [scripts/probe.mts](scripts/probe.mts)
  or the `verify-m4t` skill against the running dev server.
  [docs/verification.md](docs/verification.md) ranks the evidence and sets the
  cost rules — probe at checkpoints, not after every edit.
- Never write comments. Only exception is when user explicitly asks.
- Git hooks enforce `vpx astro check` on staged `.astro` files and `commitlint`
  on messages; run `vpx astro check` after changing any `.astro` file, and
  follow conventional commits (`type(scope): subject`, header and body lines max
  100 characters, body 200 max total), for earlier feedback.
- When writing CSS, you MUST consult [docs/conventions.md](docs/conventions.md).
- Markdown files agents read are capped at 5000 characters: `docs/**/*.md`, plus
  `AGENTS.md` and `README.md`. The number is the `limit` option of the
  `docs/max-chars` rule in `vite.config.ts`; split a file that outgrows it rather
  than growing it.
- Use British English for documentation, UI copy and code comments. Technical
  terms and API names keep their original spelling (for example CSS `color`).
- Import Phosphor icons with the `Icon` postfix (`ArrowLeftIcon`, `SunIcon`).
  The bare name (`ArrowLeft`) is a deprecated alias and must not be used in new
  code.
- Import the animated icons from `@components/icons/*` aliased with an
  `Animated` suffix (`MagnifyingGlass as MagnifyingGlassAnimated`), so the `Icon`
  postfix stays reserved for `@phosphor-icons/react`.
- The working tree can advance between your reads — re-check `git status` and
  `git log` (or re-read the reference file) immediately before dispatching
  parallel work.
- `chief-of-staff` is a key skill; use it.
- Delegate work to subagents, preferring background subagents, to protect the
  main context window. The main session focuses on direction, review and
  decisions.

## Agent skills

### Issue tracker

Local markdown under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default roles, as `Status:` lines. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `docs/GLOSSARY.md` and `docs/adr/`. See `docs/agents/domain.md`.
