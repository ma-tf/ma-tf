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
- A path that only redirects is not a page: give it a `redirects` entry in
  `astro.config.mjs`, computed by a tested feature module as `/vignettes` is
  ([ADR 026](adr/026-static-output-with-server-opt-outs.md)), and add it to the
  redirect sources of the representation map, which keeps it out of
  `staticPages` and the markdown twin edge function.

## Sections

A new section joins the sections in the page inventory
(`src/lib/page-inventory.ts`); the type check then flags each `PerSection` table
it must join. An opaque full-page background hides the sphere backdrop at rest.

## Supplementary pages

A page under a supplementary page, such as the MCP server page under Developers,
names it as `parent` in the page inventory; `parentOf` then keeps the page out
of the site navigation and adds its parent to the breadcrumbs.

About, Contact, Privacy and Developers each show three balanced cards in a row.

## Page scrollbar

On desktop with a fine pointer an overlay rail replaces the native bar and takes
no layout width. An in-flow band that bleeds under the rail adds
`ml-(--page-scrollbar-half-gutter)` to `left-1/2 w-screen -translate-x-1/2`.
To reuse the rail on an inner scroller, the scroller takes
`page-scrollbar-scroller` and a shared ancestor takes `page-scrollbar-scope`.

## Links

- **Use the `Link` component** (`src/components/link.tsx`) for anchors that sit
  in content. The shadcn primitives in `src/components/ui/**` keep their own
  treatments.
- **Links are unadorned.** No underline, at rest or on hover — the colour
  carries the affordance, which is why links sit in steel rather than at body
  colour. Dark mode needs its own steel pair because the light rest value is too
  dark against the dark background. The one exception is the Developers prose
  links, which are underlined because colour alone does not separate them from
  the body text.
- **The navigate-away icon is placed at the call site.** A prose link that
  leaves the sentence renders `ArrowSquareOutIcon` as a child of `Link`, with
  `className="inline-flex items-center gap-1"` on the anchor; a mailto link
  takes neither. Keep the label a single capitalised word (`CV`, `Contact`,
  `GitHub`) and leave surrounding words such as "page" outside the anchor.
- **Overriding `Link`'s colour needs the `dark:` pair too.** `Link`'s `dark:`
  classes carry the same specificity as a base-colour override, so overriding
  only the base colour leaves dark mode in steel.

## Ring cursor

On fine pointers the [ring cursor](GLOSSARY-features.md) replaces the system
cursor and reads its state from the markup every frame, so Tailwind's `cursor-*`
classes no longer show but still steer it. Give a clickable element that is not
a link, button or interactive role `cursor-pointer`, mark an inert control with
`aria-disabled="true"` or `cursor-not-allowed`, and opt decorative text out with
`cursor-default` or `user-select: none`; otherwise text under the pointer shows
the text cursor.

## Live cursors

A [live cursor](GLOSSARY-features.md) is placed against a cursor anchor: an
element marked `data-cursor-anchor`, by its index among the page's anchors and a
fraction of its box. Off any anchor it falls back to viewport fractions. Mark
blocks that are the same element at every width (a paragraph, a card, a post
header), never inline text. An anchor shown only at some widths stays in the
DOM, hidden by CSS, so the indices still line up; a cursor on a hidden anchor is
hidden.

Every live cursor is the same dot as the ring cursor's own, with its shadow and
no ring; the relay sends no colour. A cursor fades in when it arrives and out
when it leaves; one from a page's snapshot appears without a fade. A reader who
changes page moves along the passage, out of one page and into the other; the
relay sends the passage, which can name the section or side, never the page. On
your own flight the cursors left behind ride the leaving card; nothing changes
until the swap.

The relay rules live in `src/features/cursors/relay.ts` and the Worker in
`workers/cursors/` ([ADR 040](adr/040-live-cursors-relay-through-a-cloudflare-durable-object.md)).
To try it locally, run `vp run dev:cursors` beside `vp run dev` with
`PUBLIC_LIVE_CURSORS=true`.
