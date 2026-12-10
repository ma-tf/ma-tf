# Photography lightbox

The photo grid and the media dialog that opens a frame.

## Sub-features

- `grid`: three columns of 24 frames, each a dialog trigger.
- `lightbox`: a full-screen dark dialog (in either theme) with the caption and
  camera line above a stage holding the photo.
- `bracket-aperture`: the reveal once the photo loads; `[data-bracket-aperture]`
  carries `data-phase` (`loading`, `revealing`, `whole`, or `failed` when the
  photo cannot load), and only `whole` renders the photo with its alt. Reduced motion goes straight to `whole`.
  The aperture measures its own box; `[data-bracket-aperture-image]` holds the
  loading photo from the start and stays invisible until it is placed.
- `dialog-parallax`: on desktop, once `whole`, the frame wrapper drifts with
  the pointer at twice the photo wrapper's travel (`data-parallax` 20 and 10),
  so the gap stays 6–14px and is 10px with the pointer centred. The page's own
  `[data-parallax]` layers hold still while the dialog is open. Reduced motion
  and widths below 768px leave all of it still.
- `swipe-step`: on touch and pen, a horizontal swipe on the stage steps (left
  to next, right to previous) with the step crossfade; mouse drags, vertical
  drags, two-finger gestures and swipes from a button do not. A tap on the
  stage margin still closes; a swipe never does.
- `outside-close`: clicking anywhere but the photo, the caption or a button
  closes it. The photo keeps its own clicks, so they never reach the dialog.

## How to get to it (user POV)

Open `/photography` from the home preview, the footer, or the command palette.
Click any frame. Click the X, press Escape, or click the dialog's empty margin
to close.

## Driving it with control-m4t

Preconditions:

- `/photography` is reachable and the grid holds 24 frames.
- A 1280x900 viewport, so the media dialog takes its desktop layout.

```sh
node .agents/skills/verify-m4t/control-m4t.mjs goto /photography --viewport=1280x900
node .agents/skills/verify-m4t/control-m4t.mjs count 'button[data-slot="dialog-trigger"]'
node .agents/skills/verify-m4t/control-m4t.mjs click 'button[data-slot="dialog-trigger"]'
node .agents/skills/verify-m4t/control-m4t.mjs wait --selector='[data-slot="dialog-content"][role="dialog"]'
node .agents/skills/verify-m4t/control-m4t.mjs text '[data-slot="dialog-title"]'
node .agents/skills/verify-m4t/control-m4t.mjs wait --selector='[data-bracket-aperture][data-phase="whole"]'
node .agents/skills/verify-m4t/control-m4t.mjs screenshot photography-lightbox.png
node .agents/skills/verify-m4t/control-m4t.mjs press Escape
node .agents/skills/verify-m4t/control-m4t.mjs count '[data-slot="dialog-content"]'
```

End state: 24 triggers, the dialog shows a caption and `Shot by the <camera>`,
the phase reaches `whole` with the brackets 10px outside the photo, and the
dialog count returns to zero after Escape with focus back on the trigger.

## Gotchas

- `click` and `goto` wait for motion to settle, so sample a mid-reveal phase
  inside one `eval` that clicks and polls. `--reduced-motion` persists across
  later `goto` calls until `media default`.
- The dialog is portalled to `body > [data-slot="dialog-portal"]`; while it is
  open the header, main and footer carry `aria-hidden` and `data-base-ui-inert`.
- Nothing is portalled until a dialog opens, so a `count` of zero before opening
  is expected, not a failure.
- Thumbnails are lazy CDN images that sit under a skeleton until `load`; the
  trigger exists before the image does.
- `control-m4t` has no touch input. Drive swipes from a Playwright context with
  `hasTouch` through CDP `Input.dispatchTouchEvent`; pass explicit `timestamp`s
  for a flick, because CDP round trips stretch an unstamped 60ms gesture past
  200ms. A two-finger gesture pinch-zooms the page, so run it last. The header
  is only the top 50 to 85px at 390 wide; the astro dev toolbar sits near the
  bottom edge in dev.
