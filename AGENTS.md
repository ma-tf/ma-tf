# Agents

This project uses Astro for development and Vite+ for tooling.

- **`vp run dev`** — Astro dev server
- **`vp run build`** — Astro production build
- **`vp run preview`** — Preview the Astro build
- **`vp check --fix`** — Format and lint project
- **`vp test`** — Run the Vitest suite (Vite+ bundles Vitest; the dev and prod workflows run it)
- **`vpx astro dev stop`** — Stop the active dev server (only one you started; see [docs/testing.md](docs/testing.md#smoke-testing))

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
  Probe with [scripts/probe.mts](scripts/probe.mts) or the `verify-m4t` skill.
- You MUST consult [docs/motion.md](docs/motion.md) before changing motion,
  parallax or scroll-reveal behaviour.
- You MUST consult [docs/pages.md](docs/pages.md) before adding or changing a
  page or feature component.
- You MUST consult [docs/middleware.md](docs/middleware.md) before changing
  request handling, response headers or caching.
- You MUST consult [docs/secrets.md](docs/secrets.md) before adding or reading
  a secret or a feature flag.
- You MUST use the domain vocabulary defined in [docs/GLOSSARY.md](docs/GLOSSARY.md).

## Conventions

- Write code without comments; tool directives (`// fallow-ignore-next-line`,
  `@ts-expect-error`) are the only exception. A change's why (a browser bug, a
  CDN limit, a value tuned by eye) goes in its commit message; procedures and
  cross-cutting rules go in docs.
- Git hooks enforce `vpx astro check` on staged `.astro` files and `commitlint`
  on messages; run `vpx astro check` after changing any `.astro` file, and
  follow conventional commits (`type(scope): subject`, header and body lines max
  100 characters, body 200 max total), for earlier feedback.
- When writing CSS, you MUST consult [docs/conventions.md](docs/conventions.md).
- Markdown files agents read have a character budget; see
  [docs/lint.md](docs/lint.md#documentation-budget).
- Use British English for documentation, UI copy and commit messages. Technical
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
