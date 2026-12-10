# Ring cursor

The [ring cursor](GLOSSARY-chrome.md) replaces the system cursor on fine
pointers. `src/lib/ring-cursor-state.ts` decides its state from the element
under the pointer; `src/lib/ring-cursor.ts` draws it.

## Gates

- It starts only under `(pointer: fine)`. Touch and coarse pointers keep the
  native cursor and get no ring or dot.
- `cursor: none` keys off `data-cursor="ring"` on `<html>`, which the driver
  writes once the ring is drawn, so without JavaScript the native cursor stays.
  The client router replaces `<html>`'s attributes, so the driver writes it onto
  the incoming document before each swap.
- Reduced motion moves the ring at once and drops every fade. `data-motion`
  does not gate it: like the parallax drivers it is not an entrance.

## States

Checked in order, from the element under the pointer, every frame, so a change
under a still pointer (a scroll, a parallax shift, a control turning disabled)
shows without a move:

1. **disabled**: inside `:disabled`, `aria-disabled="true"`, `data-disabled` or
   `.cursor-not-allowed`.
2. **text**: an input that takes text, a textarea, `contenteditable` or
   `.cursor-text`.
3. **pointer**: links, buttons, `summary`, `select`, `label[for]`, the
   interactive roles, button-like inputs and `.cursor-pointer`.
4. **text** over prose: the caret hit-test lands in non-whitespace text whose
   line box holds the pointer, and neither the text's element nor an ancestor
   sets `user-select: none`. `.cursor-default` opts a subtree out.
5. **default** otherwise.

Tailwind's `cursor-*` classes are therefore still worth writing: they no
longer show, but they steer the ring.

## Drawing

- The host is a persisted `RingCursor.astro` element, so one ring and one set
  of listeners survive every client-router navigation. It is its own
  view-transition snapshot, shown live and above everything, so the ring keeps
  following during the root fade and a sphere flight.
- The dot tracks the pointer exactly; the ring springs after it
  (`stepSpring`) in position and size. Colours and the text cursor's six dots
  fade over 150ms, within [ADR 011](adr/011-motion-timing-budget.md).
- It hides when the pointer leaves the window or the window blurs, and reappears snapped to the pointer on the next move.
