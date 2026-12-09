# redcx.ca illustration lightbox

Researched 2026-12-09 from the repo [R] at `1e0b1ea` and the live deploy's
viewer chunk [V], stylesheet [S] and shell chunk [H]; `@n` is a character
offset in the minified file. Adoption, licence and open questions are in
[redcx-lightbox-adoption.md](redcx-lightbox-adoption.md).

## Summary

- The repo does not hold it: its HEAD is a static jQuery and Bootstrap site
  with no lightbox ([projects.html][Rp], [index.js][Rj]). redcx.ca is a Next.js
  app on Vercel (`x-powered-by: Next.js`), so everything below is from [V], [S], [H].
- A native `<dialog>` opened with `showModal()` and wrapped in Motion's
  `motion.dialog`; the dim is `::backdrop`, page colour `rgb(5 8 10)` at 0.96
  opacity, no blur ([S] @23663).
- The animation is two Motion layers: an SVG frame that draws itself round the
  image in 700ms, and the image arriving as 8 clip-path slices that slide in from
  staggered x offsets in 500ms. No FLIP and no View Transitions.

## How it works

1. Trigger: each thumbnail is `<button aria-label="View {title}">`; a click keeps
   `event.currentTarget` in a ref and sets the selected index ([V] @11054, @11656).
2. `AnimatePresence` mounts the viewer. `useScrollLock` sets `overflow: hidden`
   on `<html>`, ref-counted ([V] @8406); an effect calls `showModal()` ([V] @8956),
   so the top layer stands in for z-index and makes the page inert.
3. The dialog fades in over 180ms. `::backdrop` does not take the dialog's
   opacity, so the dim should appear at once (inferred, not measured).
4. A `ResizeObserver` on the stage fits a contain rect from the item's stored
   `width` and `height`; nothing renders until it is measured.
5. Frame ([V] @6837): a path 12px outside the rect with two notched corners,
   `pathLength` 0→1 over 0.7s, ease `[.65,0,.35,1]`; four 8px squares fade in
   over 0.2s after 0.55s; where the side gap exceeds 24px, two 2px gradient lines
   grow (`scaleX` 0→1) from the screen edges to the frame, 0.7s after 0.35s.
6. Image ([V] @6055): 8 copies of one `next/image` (`fill`, `object-cover`,
   `sizes="95vw"`, `priority`), each clipped to a 12.5% band. Each starts at x
   −76 to +88px and slides to 0 over 0.5s, ease `[.16,1,.3,1]`, delays 0–100ms,
   opacity 0→1 over 0.1s. When the last-delayed band ends, one image replaces
   the 8. The source is the thumbnail's asset at a larger `srcset` width, not
   preloaded, so a slow load slides in empty bands.
7. The title types in (`TypedText`, cursor ■). Previous and Next buttons and
   ←/→ wrap round the set.
8. Close: an autofocused Close button; Escape through `onCancel` with
   `preventDefault`, so the exit still animates; a click whose target is the
   dialog itself, which is only its padding, not the stage beside the image.
   The exit is the 180ms fade alone, then `close()`, and focus returns to the
   thumbnail with `preventScroll` ([V] @12657).
9. Semantics: `aria-labelledby` the title; the image is a `div role="img"` with
   the alt text, and the bands have `alt=""`.
10. Mobile: the same animation, `h-dvh`, `p-4` (`sm:p-8`), and the footer pads
    `env(safe-area-inset-bottom)`.
11. Instant mode: `useInstantMotion()` is true under Motion's `useReducedMotion()`
    or when the last input was Tab or an arrow key ([H] @61868). Every duration
    is written `0.18 * !instant`, the dialog drops `initial`, and the image
    renders whole. `MotionConfig reducedMotion="user"` and a global
    reduced-motion CSS rule back it up ([S] @23889).

Thumbnail hover: a 0.42s `glitch-slice` and a 0.8s `scan-pass` ([S] @22317).

## Key code

Paraphrased from the minified [V] @6055 and @6837:

```js
const BANDS = [
  { x: -64, d: 0 },
  { x: 42, d: 0.05 },
  { x: -22, d: 0.02 },
  { x: 88, d: 0.08 },
  { x: -46, d: 0.035 },
  { x: 18, d: 0.1 },
  { x: -76, d: 0.06 },
  { x: 34, d: 0.015 },
];
const band = 100 / BANDS.length;
<motion.div
  style={{ clipPath: `inset(${i * band}% 0 ${Math.max(0, 100 - (i + 1) * band - 0.4)}% 0)` }}
  initial={{ x: s.x, opacity: 0 }}
  animate={{ x: 0, opacity: 1 }}
  transition={{
    x: { duration: 0.5, delay: s.d, ease: [0.16, 1, 0.3, 1] },
    opacity: { duration: 0.1, delay: s.d },
  }}
/>;
const framePath = `M0 12H12V0H${w}V${h - 12}H${w - 12}V${h}H0Z`;
```

[R]: https://github.com/RedcXca/Personal-Website/tree/1e0b1eaa8baba841bb89f8fc7c0be9581d261857
[Rp]: https://github.com/RedcXca/Personal-Website/blob/1e0b1eaa8baba841bb89f8fc7c0be9581d261857/projects.html#L136-L159
[Rj]: https://github.com/RedcXca/Personal-Website/blob/1e0b1eaa8baba841bb89f8fc7c0be9581d261857/src/js/index.js
[V]: https://redcx.ca/_next/static/chunks/3yl4van-tg23v.js
[S]: https://redcx.ca/_next/static/chunks/1gup4cgzqimt-.css
[H]: https://redcx.ca/_next/static/chunks/2a821osjz7m-_.js
