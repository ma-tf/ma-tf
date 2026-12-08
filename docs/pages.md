# Pages

## Page component structure

- A page's presentational parts live in `src/features/{name}/`, with the page's
  components in `src/features/{name}/{name}.tsx`.
- `src/pages/{name}.astro` composes those components and holds no presentation
  of its own.
- A page component file exports `{Name}` (wrapper), `{Name}Header`,
  `{Name}Title`, `{Name}Description` and `{Name}Content`, plus any page-specific
  parts such as `{Name}Navigation`, `{Name}Grid` or `{Name}Card`. Omit parts a
  page does not need.
- A homepage preview card, where a page provides one, lives in a sibling
  `{name}-preview.tsx` and exports `{Name}Preview`.

## Chrome

The header and footer bars stay transparent so the corner plates ghost through
behind the chip fills; the effect must read identically in light and dark
modes. Plates live on R2 under `misc/`, not `public/`.

`Layout` takes `showFooter` as `"both"` (the default), `"mobile"`, `"desktop"`
or `"none"`, naming where the footer shows. The homepage passes `"desktop"`,
so its section nav replaces the mobile grid of footer links while the chrome
bar stays. Plate URLs reach
the `before`/`after` pseudo-elements as `--chrome-*` properties through
`style`, read with a `content-(--chrome-top-left)` class, keeping every
Tailwind class a complete string. Each plate follows its chip group's width: the
top-right shifts when the motion control hides, and on `/cv` the top-left moves
a chip's width out, as the CV chip is omitted. Below `md`, the footer
carries a top border instead of the fixed desktop bar.
The play tab under the music controls is in
[Header music](audio-music.md#play-tab).

### Page scrollbar

At `md` and up with a fine pointer, `<html>` takes `scrollbar-hidden` and
`PageScrollbar` draws an overlay rail at the right edge: a 1px hairline with a
steel plate thumb. The native bar takes layout width, shifting centred content
between pages that scroll and pages that do not; the rail takes none. The rail is
`ScrollbarRail` (`src/components/scrollbar-rail.tsx`) and its runtime is
`bindScrollbar` (`src/lib/page-scrollbar.ts`). The root rail is persisted,
`aria-hidden`, clear of the header and footer, and shows only when the page
scrolls. While it shows, `--page-scrollbar-gutter` takes the rail's width and
`<main>` pads its right side by it, so content stops before the rail. An
in-flow band that bleeds under the rail adds `ml-(--page-scrollbar-half-gutter)`
to `left-1/2 w-screen -translate-x-1/2`. The thumb follows `scroll(root)`, with
a JS fallback where scroll-driven animations are missing; dragging it or
pressing the track scrolls. The rail is decorative: the native scroller stays
the accessible one, and without JavaScript desktop shows no bar. Touch keeps the
native bar. `Layout` takes the page accent for the page's path from the page
inventory and sets `--page-accent` (400 step), `--page-accent-deep` (800) and a 45% mix on
`<body>`, which tints the thumb and hairline. With no accent it stays steel.
`text-page-accent` (the 800 step in light, 400 in dark) carries the accent into
content: the title's `TitleStop`, content link hovers and emphasised words.

The vignettes description reuses the rail with `tone="video"`. The `<p>` takes
`page-scrollbar-scroller` and a shared ancestor takes `page-scrollbar-scope`,
which points the thumb at that scroller's timeline.

## Sections

The page inventory (`src/lib/page-inventory.ts`) lists every page with its kind
and place. Its sections, in homepage order, give the homepage titles, section
links, spheres and page accents. A new section joins that list and each
`PerSection` table, which the type check enforces: the homepage row tilts and
title flickers, and the section pages' link delays. An opaque full-page background
hides the sphere backdrop at rest, as on `/music`.

## Blog post content

`src/pages/posts/[...slug].astro` passes the post's data and the MDX body to
`Post`, which owns the banner, header, meta, tags, content and signature.
`remarkPostBirdBreak` inserts a `PostBirdBreak` component at the midpoint of the
post's top-level blocks, never beside a heading; the page maps that name to the
island through the MDX `components` prop. The bird sits inline between blocks
below `md`, and in the left gutter at `md` and up.

## CV PDF

`/cv` carries a scoped `@media print` block that hides the global header and
footer and clears the sheet's viewport-height floor and padding, so print output
starts at the content. `vp run generate:cv-pdf` starts a dev server, opens `/cv`
in headless Chromium under print emulation and writes an A4 PDF with 16mm
margins and print backgrounds to `public/cv.pdf`. Rendering the page never calls
the ask service, so the generator supplies placeholder ask keys when they are
absent. The file is generated rather than committed: `vp run dev` and `vp run
build` regenerate it, and Chromium must be installed locally with `vpx
playwright install chromium`. CI installs it with `vpx playwright install
--with-deps chromium`.
