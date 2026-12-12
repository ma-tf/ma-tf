# Motion

Pick the task, then read its section or file:

- A page transition, the theme sweep or the sphere flight →
  [transitions and the flight](motion-flight.md).
- An animated icon, or refreshing the icon registry →
  [animated icons](motion-icons.md).
- Skip, reset or revisit behaviour, or a new entrance utility →
  [the motion control](#the-motion-control).
- A page-load entrance, a scroll reveal or the fold →
  [entrances and the fold](#entrances-and-the-fold).
- A drag that moves content with the finger →
  [direct manipulation](#direct-manipulation).

A tuned value's reason is in the commit that set it (`git log -L`); keep the
value unless the reason no longer holds.

## Rules

- The animation skills set durations.
- Write an even stagger with `src/lib/stagger.ts`; one with an `md:` variant
  stays a class table.
- The layout renders one sphere outside `<main>`, persisted across navigations
  as a fixed layer, with the page background on `<html>`. Changes must survive
  navigation and not assume a fresh document.
- Before changing the sphere's stroke, strand rule or canvas resolution,
  re-measure the frame rate by hand: tests cannot measure it
  ([verification](verification.md)).
- A parallax layer that mounts after load starts its own driver with
  `startPointerParallax(scope)`.
- Above 768px the footer is a fixed overlay, so the still-life card padding
  must stay taller than it.

## The motion control

`data-motion` gates only entrances and reveals: the control governs what a page
plays on its own, and skipping an entrance does not decline motion the visitor
sets off. Not gated, each with its own reduced-motion handling: the parallax
drivers, page transitions and the theme sweep, the ring cursor, live cursors
(hidden under reduced motion, though the pointer is still sent), animated icons,
the fragment loop, the cut-line drift, the still-life drip, `animate-paginate`,
the bracket aperture and shadcn's `shimmer`. The CSS reduced-motion
off-switches stay, so an OS preference works without JavaScript.

- `src/lib/root-state.ts` alone writes `data-motion`.
- A revisit finishes entrances but leaves scroll reveals playing, because they
  answer the reader's scrolling. A skip ends both.
- A new entrance utility joins the entrance rule in `global.css`, the
  reduced-motion off-switches, `ENTRANCE_SELECTOR` in
  `src/lib/client/entrance.ts` (a test holds it to the CSS rule) and, with new
  keyframes, `ENTRANCE_KEYFRAMES`. An interaction animation must not take the
  `animate-fade-*` prefix.

## Entrances and the fold

Whether an element plays its page-load entrance or waits for the reveal is
decided at runtime against the real viewport, not by breakpoint. A candidate
(`data-fold=""`) measured out of view becomes `data-fold="below"` while it is
off-screen, so the switch cannot flash. It then reveals like
`animate-reveal-<ms>`: on a trigger, not linked to scroll.

- `data-fold="settle"` skips the reveal and shows the final state below the
  fold, so on `/projects` only rows in view play the typewriter.
- On a flight arrival the fold is measured before landing
  ([flight entrances](motion-flight.md#entrances)).
- The runtime writes only `data-fold`, so a candidate can sit inside a hydrated
  island if it carries `suppressHydrationWarning`.
- Reveals hide only under `@media (scripting: enabled)`.
- The CV and blog posts have no page-load entrance or reveal: the CV is
  printable first, and a post is for reading. The prose components, shared by
  posts and the FAQ answers, carry no motion.
- Homepage titles are split into letter spans on the server, so the glyph
  resolve's alien state exists before first paint.

## Direct manipulation

Content that follows a finger tracks it one to one and has no duration, as
scroll-driven motion has none. Only the release has one: it starts from where
the finger left the content, so a new gesture can cut it short.

- In the photography dialog a touch or pen swipe moves one layer holding the
  brackets and the photograph. It never transforms an element the bracket
  aperture, the step crossfade or the pointer parallax animates.
- It follows a drag that began once the aperture was whole and has left the
  tap slop sideways, never for a mouse, a zoomed page or reduced motion.
- The photograph it moves towards peeks in beside the frame, unframed and
  outside the bracket frame, so the brackets never split. It fades out on
  release; a step still crossfades at the centre.
