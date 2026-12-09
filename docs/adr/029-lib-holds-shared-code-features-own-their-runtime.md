# ADR 029: `lib` Holds Shared Code; Features Own Their Runtime

## Context

`src/lib` grew into a flat folder of 36 modules. Fewer than half were shared:
the homepage runtime was imported only by `Layout.astro` and
`src/features/home`, the request pipeline (wide events, rate limits, API paths,
visitor hashing) only by the server, and several small modules by a single
feature each. A reader could not tell from the folder which modules were safe
to reuse, and `docs/pages.md` already puts page-owned code in
`src/features/{name}/`.

## Decision

- A module used by one feature lives in that feature. The homepage runtime
  lives in `src/features/home/runtime/`, beside the components it drives.
- `src/lib` holds code shared across features or across the site's chrome:
  browser drivers that run on every page as well as tier-neutral helpers.
- Server-only modules live in `src/lib/server/`, so code that must never reach
  the browser is grouped apart. It stays under the `@lib/*` alias, so
  `tsconfig.json` and the alias loader in
  [ADR 021](021-build-scripts-resolve-path-aliases.md) are unchanged.
- `@lib/*` never imports `@features/*`. Shared timing a feature depends on,
  such as the **Load sequence** in `home-load`, stays in `lib` and the feature
  imports it.

## Considered Options

- **New top-level aliases (`@server/*`, `@client/*`).** Rejected: each alias has
  to be mirrored in the alias loader and the lint rule, for no gain over a
  subfolder.
- **Moving the homepage runtime into `features/home` next to its `.tsx` files.**
  Rejected: `home-fragments.ts` and `home-wires.ts` would share specifiers with
  the existing `home-fragments.tsx` and `home-wires.tsx`.

## Consequences

- Moving a module changes the Ask corpus source hash, so a move is followed by
  `vp run generate:ask-corpus`.
- A later lint rule can enforce the direction (`lib` → no `features`; browser
  code → no `lib/server`).
- Browser code is not confined to a subfolder, so the top level of `lib` mixes
  browser-only and tier-neutral modules; `src/lib/client/` holds a few of the
  former but is not a rule.

## Applied To

- `src/lib/`
- `src/features/home/runtime/`
- `src/features/ask/`, `src/features/discovery/`, `src/features/posts/`
