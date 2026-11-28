# Cut lines

A cut line is a line of text cropped so only its top or bottom quarter shows,
drifting sideways behind the homepage section titles. With three quarters of every
letter gone the text cannot be read; only the cropped shapes remain.
`HomeCutLines` (`src/features/home/home-cut-lines.tsx`) renders the layer; the
cut, the drift and the wash dim live in `src/styles/global.css`.
The layer is parked with `hidden` on its root until the design settles; drop
that class to show it.

## Layer

- `HomePage` mounts `HomeCutLines` straight after `HomeGrid`. The root is
  `absolute inset-0 -z-5`, so it paints above the sphere grid (`-z-10`) and
  below the washes, the fragments (`z-0`) and the titles. It is `aria-hidden`
  and `pointer-events-none`, so it adds nothing to the accessible tree and never
  changes a title's hit area.
- The root carries `data-parallax={6}`: on desktop the pointer driver moves it
  less than any other homepage layer, so it reads as the deepest text.
- Four bands are absolutely placed at irregular heights (`top-1/14`,
  `top-2/9`, `top-3/7`, `top-4/5`) at every width.
- Each band takes the first fragment of one topic from `homeFragmentCopy`
  (`src/features/home/home-fragments.tsx`), in title order, so the copy is not
  duplicated.
- Type is `font-heading` (the Latin face, not Precursor Alpha) in `uppercase`,
  so the cut passes through every letter. Size (`text-2xl` to `md:text-7xl`),
  weight and `text-muted-foreground/15` to `/25` differ per band and are fixed
  in markup, so the stack never reads as regular and SSR is stable. Every band
  is `tracking-tighter`, so the cropped letters bunch together.

## The cut

- `cut-line-top` and `cut-line-bottom` are named utilities. Both set
  `text-box: trim-both cap alphabetic`, so the band's box runs from the cap
  height to the baseline, then clip it with `clip-path: inset(0 0 75% 0)`
  (top quarter kept) or `inset(75% 0 0 0)` (bottom quarter kept). The
  clip edge therefore falls a quarter of the cap height from the kept edge.
- Named utilities replace the arbitrary `[text-box:…]` and `[clip-path:…]`
  properties, which `shadcn/no-arbitrary-values` rejects.
- Bands alternate top and bottom halves. Neighbours carry different text, run in
  opposite directions and start from different horizontal offsets
  (`-translate-x-1/3`, `-translate-x-1/5` and so on), so two halves never line
  up into a readable word.

## Drift

- Each band's track holds its text twice in a row. `animate-cut-line-drift-<s>`
  runs `@keyframes cut-line-drift`, a linear, infinite `transform` from
  `translateX(0)` to `translateX(-50%)`, so one copy slides exactly into the
  other's place and the loop has no seam.
- The value is the loop length in seconds, set at the call site (default 120);
  the bands use 40 to 85s, roughly 25 to 70px a second. Odd bands add
  `direction-reverse` (from `tw-animate-css`), so neighbours drift in opposite
  directions.
- The drift is time-based, not scroll-linked, and continuous decorative motion:
  exempt from the 150ms budget of [ADR 011](adr/011-motion-timing-budget.md).

## Gates

- Under `prefers-reduced-motion: reduce` the utility sets `animation: none`:
  the bands stay visible and cut, but still.
- The drift is not gated on `data-motion`, matching the fragments and the
  sphere; a skip or a revisit leaves it running.
- While a title is hovered or focused, `wash-state` matches
  `&:has([data-wash]:is(:hover, :focus-within)) [data-cut-lines]` and drops the
  layer to `opacity: 0.3`; the root's `transition-opacity duration-150` eases
  the dim and `motion-reduce:transition-none` makes it instant.
