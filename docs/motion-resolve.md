# Glyph resolve

The homepage section titles and fragments first appear in the illegible
Precursor Alpha font (`public/precursoralpha.woff2`), then resolve into their
normal font one letter at a time. `src/lib/glyph-resolve.ts` runs both sweeps;
`src/lib/home-load.ts` holds every timing constant.

## Markup and CSS

- `HomeSectionTitle` (`src/features/home/home.tsx`) splits each title into
  letter spans on the server, so the alien state exists before first paint.
  Each span carries `data-glyph` (the glyph to draw) and `data-glyph-index`, a
  global index across the titles: Blog 0–3, Projects 4–11 and so on, 45 letters
  (`HOME_TITLE_LETTERS`).
- Fragment characters are the typewriter's `typewriter-char` spans;
  `markGlyphs` gives each non-space character a `data-glyph` (its own letter, or
  a random letter where the font has no glyph) when the fragment starts typing.
- `global.css` keeps the real letter in flow with
  `-webkit-text-fill-color: transparent` and draws the alien glyph as a centred
  `::after { content: attr(data-glyph) / "" }`. The slot keeps the normal
  font's width, so nothing shifts; wider alien glyphs overflow their slot
  sideways. The empty alt text keeps the overlay out of the accessible name.
- The overlay shares the letter's baseline: the `@font-face` `unicode-range`
  covers letters only, so the heading font supplies the line metrics, and
  `line-height: normal` makes the overlay's line as tall as the letter's box.
- A settled letter carries `data-resolved`. The alien state applies only under
  `@media (scripting: enabled) and (prefers-reduced-motion: no-preference)` and
  `html:not([data-motion])`, so reduced motion, a revisit and a skip all show
  readable text without waiting for JavaScript.
- `@font-face` uses `font-display: block`, and `Layout.astro` preloads the font
  on `/` only.

## Timing

- Each letter scrambles through `HOME_RESOLVE_FRAMES` random glyphs, then
  settles, within `HOME_RESOLVE_MS` (90ms); letters start
  `HOME_RESOLVE_STEP_MS` (20ms) apart, an exemption in
  [ADR 011](adr/011-motion-timing-budget.md).
- The title sweep starts at `HOME_RESOLVE_START_MS` (2150ms), when the last
  title has finished flickering, and runs left to right, title by title.
  `HOME_LOAD_MS` (3120ms) is the end of its last letter; `startAfterHomeLoad`
  holds the fragment loop until then.
- A fragment's sweep starts when it has finished typing, with the same step and
  scramble. Retiring or hiding the fragment cancels it.

## Interaction and motion control

- Hovering or focusing a `[data-title]` resolves that title's remaining letters
  at once; the sweep carries on with the other titles on its schedule.
- `startTitleResolve` is a scripted entrance, like the typewriter: it declines
  under reduced motion or any `data-motion` value and registers with the
  entrance gate ([Reduced motion](motion-control.md)). The motion control stays on
  skip while it runs, a skip finishes it at once, and the control turns to
  reset only after it ends ([ADR 019](adr/019-replay-motion-control.md)).
- Both starters are page-scoped through `onEveryPage` and cancel their timers
  on navigation ([ADR 027](adr/027-client-router-keeps-the-music-playing.md)).
