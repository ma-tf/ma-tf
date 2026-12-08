# ADR 029: `lib` Holds Shared Code; Features Own Their Runtime

## Context

`src/lib` grew into a flat folder of 36 modules. Fewer than half were shared:
the homepage runtime (`home-fragments`, `home-wires`, `home-preview`,
`home-switch`, `fragment-placement`, the sphere modules) was imported only by
`Layout.astro` and `src/features/home`, the request pipeline (wide events, rate
limits, API paths, visitor hashing) only by the server, and `json`, `sse`, `xml`
and `remark-post-bird-break` by a single feature each. A reader could not tell
from the folder which modules were safe to reuse, and `docs/pages.md` already
puts page-owned code in `src/features/{name}/`.

## Decision

- A module used by one feature lives in that feature. The homepage runtime
  lives in `src/features/home/runtime/`, beside the components it drives.
- Server-only modules live in `src/lib/server/`; modules that run in the browser
  on every page live in `src/lib/client/`. Both stay under the `@lib/*` alias,
  so `tsconfig.json` and the alias loader in
  [ADR 021](021-build-scripts-resolve-path-aliases.md) are unchanged.
- The top level of `src/lib` holds only modules shared across both tiers or
  several features (`cdn`, `feature-flags`, `utils`, `page-inventory`,
  `command-menu`, `accept`).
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
- A later lint rule can enforce the direction (`lib` → no `features`; `client`
  ↔ `server` never) once the folders exist.

## Applied To

- `src/lib/`
- `src/features/home/runtime/`
- `src/features/ask/`, `src/features/discovery/`, `src/features/posts/`
