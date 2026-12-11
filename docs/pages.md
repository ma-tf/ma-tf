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

## Chrome

The header and footer bars stay transparent so the corner plates ghost through
behind the chip fills; the effect must read identically in light and dark
modes. Plates live on R2 under `misc/`, not `public/`. Plate URLs reach the
`before`/`after` pseudo-elements as `--chrome-*` properties through `style`, so
every Tailwind class stays a complete string.

The homepage shows the footer on desktop only because its section nav replaces
the mobile grid of footer links.

### Page scrollbar

At `md` and up with a fine pointer, the native bar is hidden and an overlay rail
is drawn instead: the native bar takes layout width, shifting centred content
between pages that scroll and pages that do not; the rail takes none. The rail
is decorative: the native scroller stays the accessible one, and without
JavaScript desktop shows no bar. Touch keeps the native bar.

An in-flow band that bleeds under the rail adds
`ml-(--page-scrollbar-half-gutter)` to `left-1/2 w-screen -translate-x-1/2`.
To reuse the rail on an inner scroller (as the vignettes description does), the
scroller takes `page-scrollbar-scroller` and a shared ancestor takes
`page-scrollbar-scope`.

### Ring cursor

On fine pointers the [ring cursor](GLOSSARY-features.md) replaces the system
cursor and reads its state from the markup every frame, so Tailwind's `cursor-*`
classes no longer show but still steer it. Give a clickable element that is not
a link, button or interactive role `cursor-pointer`, mark an inert control with
`aria-disabled="true"` or `cursor-not-allowed`, and opt decorative text out with
`cursor-default` or `user-select: none`; otherwise text under the pointer shows
the text cursor.

- `cursor: none` keys off `data-cursor="ring"` on `<html>`, set only while the
  ring draws, so without JavaScript, or after a frame throws, the native cursor
  stays. `src/lib/root-state.ts` carries it across router swaps.
- The host is a persisted element and its own live view-transition snapshot, so
  one ring follows through the root fade and a sphere flight.

## Sections

A new section joins the sections in the page inventory
(`src/lib/page-inventory.ts`); the type check then flags each `PerSection` table
it must join. An opaque full-page background hides the sphere backdrop at rest,
as on `/music`.

## Blog post content

`remarkPostBirdBreak` inserts a `PostBirdBreak` component by name, so the post
page must map that name to the island through the MDX `components` prop.

## CV PDF

`public/cv.pdf` is generated, not committed: `vp run dev` and `vp run build`
regenerate it, and Chromium must be installed locally with
`vpx playwright install chromium`.
