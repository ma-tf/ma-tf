# redcx.ca lightbox: adoption for m4t.tf

Companion to [redcx-lightbox.md](redcx-lightbox.md), which cites the sources
for the redcx side.

## Outcome

Adopted as the **bracket aperture** in the **photography dialog**
([glossary](../GLOSSARY-photography.md)), exempt from the timing budget by
[ADR 035](../adr/035-bracket-aperture-exempt-from-the-timing-budget.md). The
dialog no longer uses `DialogContent`, the frame sits 10px outside the photo,
and the dimensions come from `onLoad`. The rest of this note is the state
before adoption.

## What we had

`PhotographyDialog` (`src/features/photography/photography-dialog.tsx`, on the
Photography section page) already does the dialog half:

- Base UI `Dialog` through `@ui/dialog`'s `DialogContent`: backdrop `bg-black/10`
  with `backdrop-blur-xs`, content fade plus `zoom-in-95`, both 100ms.
- Base UI already gives what redcx wires by hand: Escape, focus trap, focus
  return to the trigger and scroll lock. A click on the content's own box closes
  it, the same `target === currentTarget` test redcx uses.
- A low-res `thumbSrc` in the grid and the full `src` in the dialog, behind a
  spinner until `onLoad`; a sound through `useSfxOnChange`.
- Missing: any reveal motion, and image dimensions (`PhotographyDialogPhoto` has
  none), which the frame needs before the image loads.

## What adoption would take

1. Dim: retune the `media` backdrop towards redcx's near-opaque page colour
   (for example `bg-background/95`, no blur), not swap Base UI for a native
   `<dialog>`.
2. Library: `motion` is already a dependency. The frame is a `motion.path`
   animating `pathLength` plus `motion.rect` corner squares; the slices are 8
   `motion.div` bands with `clipPath: inset(...)`, replaced by one `<img>` when
   the last-delayed band finishes.
3. Rect: either add `width` and `height` to `PhotographyDialogPhoto` from build
   time image metadata, so the frame draws while the image loads (redcx's way),
   or start both layers from `onLoad` using `naturalWidth` and `naturalHeight`,
   which replaces the spinner with the frame. The second needs no data change.
4. Timing: [ADR 011](../adr/011-motion-timing-budget.md) caps transitions at
   150ms with 50ms staggers. redcx runs 700ms (frame) and 500ms (slices). Either
   compress (frame and bands at 150ms, bands 0–50–100ms apart), or record an
   exemption in a new ADR, as icon choreography and the sphere flight have.
5. Reduced motion: opening the dialog is not an entrance, so `data-motion`
   does not gate it ([motion-control.md](../motion-control.md)). Give it its own
   handling with Motion's `useReducedMotion()`, as `animated-icon.tsx` does:
   render the image whole, skip the frame draw and bands, keep only the fade.
   redcx also goes instant after keyboard input; optional.
6. Colour: stroke the frame in the page accent so it reads in light and dark.
7. Exit: keep Base UI's fade-out; redcx does not reverse the reveal either.
8. Verify the frame's gap around the image with the probe
   ([verification.md](../verification.md)), not by reading source.

Top recommendation: keep Base UI and the `thumbSrc`/`src` split, add a
`motion` reveal (frame `pathLength` plus clip-path bands) started from
`onLoad`, gated by `useReducedMotion()`, and decide the ADR 011 budget first.

## Licence

The repo has no licence file and the GitHub API reports `license: null`; its
footer reads "ART & DESIGN © 2026 BY REDCXCA. ALL RIGHTS RESERVED."
([projects.html L421][Rf]). Without a licence default copyright applies: no
right to copy its code, art, fonts or values verbatim, and the live bundles are
not published as source at all. The techniques themselves (clip-path bands,
`pathLength` frame, `::backdrop` dim) are common ideas; reimplement them in our
own code with our own values and none of their assets. This is not legal advice.

## Open questions

- Does the dim really appear at once while the content fades? Check in a
  browser.
- The repo was pushed on 2026-11-16 but its HEAD dates from 2026-10-19 and holds
  the old site; the Next.js source may be private or unpushed.

[Rf]: https://github.com/RedcXca/Personal-Website/blob/1e0b1eaa8baba841bb89f8fc7c0be9581d261857/projects.html#L421
