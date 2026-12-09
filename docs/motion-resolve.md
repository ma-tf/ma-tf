# Glyph resolve

The homepage section titles and fragments first appear in the illegible
Precursor Alpha font (`public/precursoralpha.woff2`), then resolve into their
normal font one letter at a time. `src/lib/home-load.ts` holds every timing
constant.

## Markup and CSS

- `HomeSectionTitle` (`src/features/home/home.tsx`) splits each title into
  letter spans on the server, so the alien state exists before first paint.
- A fragment character the font has no glyph for gets a random letter's glyph.
- `global.css` keeps the real letter in flow with
  `-webkit-text-fill-color: transparent` and draws the alien glyph as a centred
  `::after { content: attr(data-glyph) / "" }`. The slot keeps the normal
  font's width, so nothing shifts; wider alien glyphs overflow their slot
  sideways. The empty alt text keeps the overlay out of the accessible name.
- The overlay shares the letter's baseline: the `@font-face` `unicode-range`
  covers letters only, so the heading font supplies the line metrics, and
  `line-height: normal` makes the overlay's line as tall as the letter's box.
- The alien state applies only under `@media (scripting: enabled) and
  (prefers-reduced-motion: no-preference)` and `html:not([data-motion])`, so
  reduced motion, a revisit and a skip all show readable titles without
  waiting for JavaScript. Fragments belong to the loop, not the entrance:
  inside `[data-home-fragment]` only reduced motion keeps them readable.
- `font-display: block` avoids a flash of the readable fallback; the font is
  preloaded on `/` only.

## Timing

- The per-letter scramble and 20ms step are an exemption in
  [ADR 011](adr/011-motion-timing-budget.md).
- The title sweep starts when the last title has finished flickering. The
  fragment loop waits 1s beyond the sweep's last letter.

## Interaction and motion control

- Hovering or focusing a `[data-title]` resolves that title's remaining letters
  at once; the sweep carries on with the other titles on its schedule.
- The title resolve is a scripted entrance, like the typewriter: it declines
  under reduced motion or any `data-motion` value and registers with the
  entrance gate ([Reduced motion](motion-control.md)). The motion control stays on
  skip while it runs, a skip finishes it at once, and the control turns to
  reset only after it ends ([ADR 019](adr/019-replay-motion-control.md)).
- Every resolve holds the shared resolve loop sound until one pass before
  it ends ([Resolve loop](audio-loops.md#resolve-loop)).
- Both sweeps are page-scoped
  ([ADR 027](adr/027-client-router-keeps-the-music-playing.md)).
