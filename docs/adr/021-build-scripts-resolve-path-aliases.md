# ADR 021: Build Scripts Resolve Path Aliases at Runtime

The `scripts/*.mts` files import shared `src` modules through tsconfig path
aliases, which the linter requires, but plain `node` cannot resolve them. They
run on Node's built-in type stripping plus `scripts/alias-loader.mjs`, a resolve
hook that reads `compilerOptions.paths` from `tsconfig.json`, rather than `tsx`:
the scripts use no JSX or other syntax that needs a transform, so only module
resolution was missing.

The trade-off: a script, and every module it imports, must be erasable
TypeScript. Importing a `.tsx` module or React code fails to load, because Node
does not transform JSX. Switch to `tsx` if a script ever needs that.
