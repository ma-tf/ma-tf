# Pages

## Page component structure

- A page's presentational parts live in `src/features/{name}/{name}.tsx`;
  `src/pages/{name}.astro` composes them and holds no presentation of its own.
  A route that a flag can remove lives in its feature folder and is injected
  by an integration instead
  ([ADR 037](adr/037-flag-gated-routes-are-injected.md)); the CV is one.
- A page component file exports `{Name}` (wrapper), `{Name}Header`,
  `{Name}Title`, `{Name}Description` and `{Name}Content`, plus any page-specific
  parts such as `{Name}Navigation`, `{Name}Grid` or `{Name}Card`. Omit parts a
  page does not need.
- A homepage preview card, where a page provides one, lives in a sibling
  `{name}-preview.tsx` and exports `{Name}Preview`.

## Sections

A new section joins the sections in the page inventory
(`src/lib/page-inventory.ts`); the type check then flags each `PerSection` table
it must join. An opaque full-page background hides the sphere backdrop at rest.

## Page scrollbar

On desktop with a fine pointer an overlay rail replaces the native bar and takes
no layout width. An in-flow band that bleeds under the rail adds
`ml-(--page-scrollbar-half-gutter)` to `left-1/2 w-screen -translate-x-1/2`.
To reuse the rail on an inner scroller, the scroller takes
`page-scrollbar-scroller` and a shared ancestor takes `page-scrollbar-scope`.

## Ring cursor

On fine pointers the [ring cursor](GLOSSARY-features.md) replaces the system
cursor and reads its state from the markup every frame, so Tailwind's `cursor-*`
classes no longer show but still steer it. Give a clickable element that is not
a link, button or interactive role `cursor-pointer`, mark an inert control with
`aria-disabled="true"` or `cursor-not-allowed`, and opt decorative text out with
`cursor-default` or `user-select: none`; otherwise text under the pointer shows
the text cursor.
