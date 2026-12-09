# Conventions

## Styling

- **Use design tokens, not raw colours.** Reference the theme tokens in
  `src/styles/global.css` rather than hardcoded hex/oklch values. The shadcn
  rules that enforce this and the arbitrary-value allowlist are off in `.astro`
  files ([lint.md](lint.md#astro-files)), so follow them by hand there.
- **Write mobile-first.** Layer `md:` (and up) variants over the base layout;
  never undo a desktop layout with `max-md:`.
- **Extend the arbitrary-value `allow` list only** when a value has no token or
  utility alternative.
- Use arbitrary properties (`[property:value]`) for CSS that has no Tailwind
  utility, e.g. `[clip-path:...]` or `[filter:...]`. Math functions in arbitrary
  values need no underscores: Tailwind v4 normalises operators, so
  `w-[calc(100%-2rem)]` compiles to `width: calc(100% - 2rem)`.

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
- **The navigate-away icon is placed at the call site.** Links that leave the
  sentence (the about, contact and privacy prose links) render
  `ArrowSquareOutIcon` as a child of `Link`, with the anchor carrying
  `className="inline-flex items-center gap-1"`; the mailto link takes neither.
  Keep the label a single capitalised word (`CV`, `Contact`, `GitHub`) and leave
  surrounding words such as "page" outside the anchor.
- **Overriding `Link`'s colour needs the `dark:` pair too.** `Link`'s `dark:`
  classes carry the same specificity as a base-colour override, so overriding
  only the base colour leaves dark mode in steel.

## clip-path

`clip-path` clips the element's own border, outline, box-shadow, and filter. To
draw a shadow or outline that follows a clipped shape, apply
`filter: drop-shadow(...)` to an unclipped parent (wrapper) element instead.

## Transitions

Never use `transition-all`: it animates every changed property, including
expensive layout properties and instant ones such as focus rings. Name the
properties being animated, e.g. `transition-colors` or
`transition-[opacity_200ms,transform_200ms]`.
