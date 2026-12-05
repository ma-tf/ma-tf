# Reduced motion and the motion control

- `prefers-reduced-motion: reduce` disables both parallax drivers in
  `src/lib/parallax.ts`, and each entrance and reveal utility in `global.css`.
- The mobile `Back to top` button (`src/lib/scroll-to-top.ts`) scrolls smoothly
  by default and jumps when the media query matches.
- The `data-motion` control is separate. `data-motion="skipped"` and
  `data-motion="revisit"` (ADR 019) disable only the page-load entrances
  (`revisit` finishes them at once so [the fold](motion-reveal.md#the-fold)
  still applies); `skipped` also disables the scroll reveals. The parallax drivers are not
  gated by `data-motion` — the control is scoped to entrances and reveals,
  leaving parallax to its own reduced-motion handling.
- A [sphere flight](motion-sideways.md#entrances) holds a first visit's entrance
  until it lands, then plays it; a revisit stays a revisit.
- The typewriter on `/developers` is treated as an entrance: `startTypewriter`
  declines under reduced motion or any `data-motion` value, and the control can
  finish it at once (ADR 019).
- The homepage glyph resolve is treated the same way: `startTitleResolve`
  declines under reduced motion or any `data-motion` value, holds the control on
  skip while it runs, and a skip finishes it at once
  ([Glyph resolve](motion-resolve.md)). The alien font itself is gated in CSS,
  so every gated state shows readable titles and fragments.
- Every `[data-motion-control]` stays in sync: the header renders one in each
  bar, and `startMotionControl()` drives them all. The control is a
  server-rendered component plus the deferred `src/lib/motion-control.ts`, so it
  decides skip/reset before React would hydrate; `global.css` picks the icon
  from `data-mode` and `data-motion` ([ADR 019](adr/019-replay-motion-control.md)).
- Reset forgets the current page's visit and replays it. In reset mode only, a
  shift-click or a 500ms touch long-press clears the whole `visited-pages` store
  first, so every page replays its entrance this tab session. The long-press
  swallows its release click, even after the replay has rebuilt the control,
  and the button sets `touch-action: none` and suppresses the callout so the
  browser cannot cancel or hijack the press. The `title` names both shortcuts.
- The reset icon turns counter-clockwise on hover or `:focus-visible`, a CSS
  keyframe beside the crossfade in `global.css`. It is interaction-triggered icon
  choreography, exempt from the 150ms budget
  ([ADR 011](adr/011-motion-timing-budget.md)).
- Scroll-driven motion is exempt from the 150ms budget of
  [ADR 011](adr/011-motion-timing-budget.md): `animate-fade-in-scroll` maps to
  scroll position, not time, as do the parallax drivers. `animate-reveal` is
  trigger-based rather than scroll-linked; its duration is declared at the call
  site (`animate-reveal-<ms>`) and is also exempt from the 150ms cap.
