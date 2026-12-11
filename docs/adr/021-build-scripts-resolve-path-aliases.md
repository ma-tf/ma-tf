# ADR 021: Build Scripts Resolve Path Aliases at Runtime

## Context

Every import uses a tsconfig path alias, enforced by the linter; relative imports
are forbidden. The `scripts/*.mts` files run under plain
`node`, which does not read tsconfig `paths`, so a script cannot import another
local module at runtime. That is why `generate-ask-corpus.mts` had to hold all of
its logic in one file, importing the shared `McpResource` type only as a
type-only import that is erased before Node ever resolves it.

Moving the corpus logic into the pure module `src/features/ask/corpus/` (see
[testing](../testing.md)) needs the shell to import that
module as a value, so the alias gap had to be closed.

## Decision

`scripts/alias-loader.mjs` registers a Node module resolve hook
(`module.registerHooks`) that reads `compilerOptions.paths` from `tsconfig.json`
at startup and maps each matching specifier to a file URL, choosing the longest
matching path key and probing source extensions and `index` files. The corpus
commands run the generator with
`node --import ./scripts/alias-loader.mjs scripts/generate-ask-corpus.mts`.

The loader changes nothing for tests or source: Vitest and `tsc` already resolve
the same aliases, so a script and the modules it imports now use the aliases the
linter requires.

## Considered Options

No reason for rejecting a third-party runner was recorded; the trade-off below
is the one the codebase reflects.

- **`tsx`.** Runs scripts through its own esbuild transform and resolves
  tsconfig paths, but adds a direct dependency and replaces Node's built-in type
  stripping, which the pinned Node already provides, to close a gap that is only
  module resolution.
- **`jiti`.** Present only as a transitive dependency of the toolchain; using it
  would make it a direct one and route scripts through its own transform and
  module cache, again for resolution alone.

## Consequences

### Positive

- Scripts can import local modules with the same aliases as `src`, so build
  logic can live in a feature module instead of one monolith.
- No new dependency and no bundler; the loader uses Node's own resolver hook.
- Tests and type-checking are unaffected, because they already resolve aliases.

### Negative

- The loader reads `compilerOptions.paths` from `tsconfig.json` at startup rather
  than keeping its own list, so there is one source of truth and no alias list to
  drift; a malformed `tsconfig.json` now stops the aliased scripts as well.
- `node --import` is now required by every command that runs the generator; the
  `package.json` scripts that call it carry the flag, and CI inherits them.
- The loader relies on `module.registerHooks`, available only on Node 22.15+ and
  pinned by `.node-version` to 26.

## Applied To

- `scripts/alias-loader.mjs`
- `package.json`
