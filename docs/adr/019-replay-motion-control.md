# ADR 019: One Motion Control for Skip, Replay and Revisit

## Context

Entrance motion is gated only by the operating system's
`prefers-reduced-motion` preference, which cannot be changed for one page alone.
Entrances stagger over a second or more, and a scripted entrance such as the
typewriter can run for several seconds.

They also replayed on every navigation, including a return to a page already
seen in the tab, so moving back and forth re-watched the reveal.

The entrances are plain CSS that start at first paint, so whether a page plays
its entrance at all cannot wait for any script that runs after it.

## Decision

- **One control, three states.** A single control in the header's fixed cluster
  offers **skip** while an entrance runs, **reset** once it has finished or was
  suppressed, and is hidden under reduced motion or on a page with no entrance.
  Reset replays the current page's entrance; a shift-click or touch long-press
  also forgets every other visited page.
- **Visited pages are per tab.** Pathnames seen in the tab are kept in
  `sessionStorage` (`visited-pages`), so a return within the tab skips the load
  entrance and a new tab plays it once.
- **The revisit decision is made before paint.** An inline script in
  `Layout.astro`, generated from `src/lib/root-state.ts` so the store's key and
  path normalisation live once, reads the store and sets `data-motion="revisit"`
  on `<html>` before the body is parsed; CSS keys off `data-motion`, so a
  revisit never flashes an entrance. Revisits finish entrances at once rather
  than removing them, so [the fold](../motion-reveal.md#the-fold) still sees
  them, and leave scroll reveals playing because they answer the reader's own
  scrolling. A skip turns both off.
- **The control is part of the header island.** It is a React component in
  `src/components/header.tsx`, started on every page through `onEveryPage`, and
  takes its initial state from the `data-motion` value the pre-paint script
  already wrote. It is server-rendered hidden, so no state flashes before it
  starts.
- **Scope is entrances and reveals.** The theme sweep
  ([ADR 010](010-theme-transitions-via-view-transitions.md)), parallax and other
  ambient motion keep their own reduced-motion handling, and the CSS
  reduced-motion off-switches stay, so a visitor whose OS reduces motion is
  covered without JavaScript.

The control first shipped as a static Astro component with a deferred script so
it ran before React hydration. It moved into the React header when the header
was rebuilt as a client island; the commit gives no reason specific to the
control.

[ADR 027](027-client-router-keeps-the-music-playing.md) supersedes two parts of
the original decision: reset replays through the client router instead of a
full reload, and the revisit decision for in-site navigations is written onto
the incoming document before the swap, because the router does not re-run the
inline script.

**Amendment: one owner for the entrance phase.** `src/lib/client/entrance.ts`
owns the entrance phase (waiting for a flight, running, finished, skipped,
revisit, declined, none) and its finish detection, for CSS and scripted
entrances alike, including entrances that start late. The control only maps a
phase to a state and calls the phase's skip and replay; skip shows while a
flight is still flying. Finished is final for the page. The fallback forces
reset without checking again, but only once the tracked CSS animations are due
to end plus a margin, and never while a scripted entrance is registered.
`src/lib/root-state.ts` alone writes `data-motion`.

## Consequences

### Positive

- A visitor can end an entrance, and replay one they skipped or a revisit
  suppressed, without opening a new tab.
- Entrances play once per page per tab without a visitor pressing anything,
  then the control remains as a reset affordance.
- The entrance itself never depends on JavaScript having loaded: the decision is
  made before paint and the control only reflects it.

### Negative

- The control appears only once the header island has hydrated, so the start of
  an entrance cannot be skipped.
- The control is standing rather than transient on any page with an entrance,
  and a return within the tab shows no entrance, so content appears immediately
  and can read as abrupt.
- A new entrance utility must be added to the entrance rule, the reduced-motion
  off-switches, the entrance selector and, if it brings new keyframes, the
  entrance keyframes.
- Detecting when an entrance has finished is best-effort: a CSS animation whose
  finish never settles holds skip until a second after it was due to end.

## Applied To

- `src/components/header.tsx`
- `src/lib/motion-control.ts`
- `src/lib/root-state.ts`
- `src/lib/client/entrance.ts`
- `src/styles/global.css`
- `src/layouts/Layout.astro`
