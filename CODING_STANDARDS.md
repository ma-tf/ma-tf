# Coding standards

Rules every change follows. Tooling enforces much more; don't restate it here.

## Code

- **No comments.** Tool directives (`// fallow-ignore-next-line`,
  `@ts-expect-error`) are the only exception. A change's why (a browser bug, a
  CDN limit, a value tuned by eye) goes in its commit message; procedures and
  cross-cutting rules go in docs.
- **British English** for UI copy and docs. Technical terms and API names keep
  their spelling (CSS `color`).
- **Icons.** Phosphor icons take the `Icon` postfix (`ArrowLeftIcon`); the bare
  name is a deprecated alias. Animated icons from `@components/icons/*` are
  aliased with an `Animated` suffix
  (`MagnifyingGlass as MagnifyingGlassAnimated`).
- **Placement.** Shared code lives in `src/lib`; a feature owns its runtime
  ([ADR 029](docs/adr/029-lib-holds-shared-code-features-own-their-runtime.md)).
  Pages, links and the cursor follow [pages.md](docs/pages.md).

## Styling

- **Design tokens, not raw colours.** Use the theme tokens in
  `src/styles/global.css`. The shadcn rules are off in `.astro` files
  ([lint.md](docs/lint.md#astro-files)), so follow them by hand there.
- **Mobile-first.** Layer `md:` (and up) over the base layout.
- **Extend the arbitrary-value `allow` list only** when no token or utility
  fits. Math in arbitrary values needs no underscores: `w-[calc(100%-2rem)]`.
- **Never `transition-all`.** Name the properties: `transition-colors`,
  `transition-[opacity_200ms,transform_200ms]`.
- **`clip-path` clips the element's own shadow and outline.** Put
  `filter: drop-shadow(...)` on an unclipped wrapper instead.
- **Motion** follows [motion.md](docs/motion.md).

## Tests

- Wait with `vi.useFakeTimers()` and `vi.advanceTimersByTimeAsync`, never real
  `setTimeout` sleeps.
- A Node test must not rely on state another file left behind.
- Pin a visual claim as a unit test where it can be
  ([verification.md](docs/verification.md)).

## Code review

A standards review runs both tools against the change's base ref and reports
each finding in the changed code with its rule and location:

- `vpx fallow review --base <ref> --brief` for dead code, duplication,
  complexity and styling. It always exits 0; read the verdict from the output.
- `vpx react-doctor --scope changed --base <ref> --verbose -y --no-score` for
  React accessibility, performance, security and correctness.

A tool that fails to run is reported, not skipped.
