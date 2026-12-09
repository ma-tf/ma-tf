# Homepage text

## Glyph resolve

The section titles and fragments first appear in the illegible Precursor Alpha
font, then resolve into their normal font one letter at a time.

- Titles are split into letter spans on the server, so the alien state exists
  before first paint.
- The real letter stays in flow with a transparent text fill and the alien glyph
  is drawn as `::after { content: attr(data-glyph) / "" }`. The slot keeps the
  normal font's width, so nothing shifts; wider alien glyphs overflow sideways.
  The empty alt text keeps the overlay out of the accessible name.
- The overlay shares the letter's baseline because the `@font-face`
  `unicode-range` covers letters only, so the heading font supplies the line
  metrics; `line-height: normal` makes the overlay's line as tall as the letter.
- The alien state is gated in CSS (scripting, no reduced motion, no
  `data-motion`), so reduced motion, a revisit and a skip show readable titles
  without waiting for JavaScript. Fragments belong to the loop, not the
  entrance: inside `[data-home-fragment]` only reduced motion keeps them
  readable.
- `font-display: block` avoids a flash of the readable fallback; the font is
  preloaded on `/` only.
- The title resolve is a scripted entrance: the motion control stays on skip
  while it runs and turns to reset only after it ends.

## Fragment loop

The fragments reuse the typewriter without its caret or motion-control events.
The loop is continuous decorative motion, not governed by the motion control.

## Cut lines

Text cropped to its top or bottom quarter, drifting behind the section titles so
only the cropped shapes read. The layer is parked with `hidden` on its root
until the design settles; drop that class to show it.

- `data-parallax={6}` moves it less than any other homepage layer, so it reads
  as the deepest text.
- The band copy is the first fragment of each topic, so the copy is not
  duplicated.
- Type is the Latin heading face in uppercase, so the cut passes through every
  letter, and `tracking-tighter` bunches the cropped letters. Size, weight and
  opacity are fixed per band in markup so the stack never reads as regular and
  SSR is stable.
- `cut-line-top` and `cut-line-bottom` are named utilities because
  `shadcn/no-arbitrary-values` rejects arbitrary `[text-box:…]` and
  `[clip-path:…]`. `text-box: trim-both cap alphabetic` makes the box run cap
  height to baseline, so the 75% inset falls a quarter of the cap height from
  the kept edge.
- Neighbouring bands alternate halves, carry different text, drift in opposite
  directions and start at different offsets, so two halves never line up into a
  readable word.
- Each track holds its text twice and drifts to `translateX(-50%)`, so one copy
  slides exactly into the other's place and the loop has no seam.
- The drift is not gated on `data-motion`, matching the fragments and the
  sphere.
