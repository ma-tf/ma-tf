# Reduced motion and the motion control

The control offers skip while an entrance runs and reset once it has finished or
was suppressed, and hides under reduced motion or on a page with no entrance.
Visited pages are kept per tab in `sessionStorage`, so a return is a revisit and
a new tab plays each entrance once.

## What `data-motion` gates

Only entrances and reveals: the control governs what a page plays on its own,
and skipping an entrance does not decline motion the visitor sets off. Not
gated, each with its own reduced-motion handling: the parallax drivers, page
transitions and the theme sweep, the ring cursor, animated icons, the fragment
loop, the cut-line drift, the still-life drip, `animate-paginate`, the bracket
aperture and shadcn's `shimmer`. The CSS reduced-motion off-switches stay, so an
OS preference works without JavaScript.

## Rules

- `src/lib/root-state.ts` alone writes `data-motion`. Its pre-paint script
  marks a revisit before the body parses, so it never flashes; the router does
  not re-run it, so in-site navigations write the value onto the incoming
  document before the swap.
- A revisit finishes entrances at once rather than removing them, so
  [the fold](motion-reveal.md#the-fold) still sees them, and leaves scroll
  reveals playing because they answer the reader's scrolling. A skip ends both.
- A new entrance utility joins the entrance rule in `global.css`, the
  reduced-motion off-switches, the entrance selector in
  `src/lib/client/entrance.ts` (a test holds it to the CSS rule) and, with new
  keyframes, `ENTRANCE_KEYFRAMES`.
- Finish detection is best-effort: an animation whose `finished` never settles
  holds skip until a fallback a second after it was due to end.
- The control is server-rendered hidden, so a revisit never flashes skip.
- A shift-click or touch long-press on reset forgets every visited page. The
  button sets `touch-action: none` so the browser cannot cancel the press.
