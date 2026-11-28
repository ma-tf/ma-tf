# CSS animation utilities

Defined in `src/styles/global.css`.

| Utility                  | Kind               | Notes                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------ | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `animate-fade-in`        | Page-load entrance | `flickerIn` over 1s; consumes `--delay`.                                                                                                                                                                                                                                                                                                                                                                                     |
| `animate-fade-up-*`      | Page-load entrance | Wildcard: distance in px then optional `/duration` (`animate-fade-up-32/300`). Two keyframes.                                                                                                                                                                                                                                                                                                                                |
| `animate-reveal-*`       | Scroll reveal      | Wildcard: optional duration in ms, default 500 (`animate-reveal`, `animate-reveal-300`). Hidden under `@media (scripting: enabled)` until about 40% of the element is in view, then `is-revealed` transitions `opacity` and `translateY(16px)`. The hidden state lives inside the utility, so a call site can cancel it above `md:` with `md:opacity-100 md:transform-none`; the still-life cards hold the reveal to mobile. |
| `animate-fade-in-scroll` | Scroll reveal      | `animation-timeline: view()`, range `entry 10% … 70%`. Currently no call sites.                                                                                                                                                                                                                                                                                                                                              |
| `animation-delay-*`      | Delay token        | Sets `--delay` in ms; consumed by all of the above.                                                                                                                                                                                                                                                                                                                                                                          |
| `fade-move-delay-*`      | Delay token        | Sets `--fade-move-delay`, offsetting only the `animate-fade-up-*` move half.                                                                                                                                                                                                                                                                                                                                                 |
| `animate-icon-peek`      | Icon choreography  | Tilt-and-settle for a hovered or `:focus-visible` icon (the CV link); applied `motion-safe:` so it is silent under reduced motion, and exempt from the 150ms budget ([ADR 011](adr/011-motion-timing-budget.md)).                                                                                                                                                                                                            |

`animate-rock-roll` is the error-page ball: it rolls out right and back in from the left for the length of `rock.ogg`, and is also disabled under reduced motion.

Every entrance and reveal utility disables itself under
`prefers-reduced-motion: reduce`. `animate-icon-crossfade` and the typewriter
caret are continuous loops, also exempt from ADR 011, as is `animate-icon-peek`
(interaction-triggered icon choreography). The `shimmer` utility
imported from shadcn is a third: it sweeps the Ask status label
(`src/features/faq/answer-body.tsx`), disables itself under reduced motion, and
is not gated by `data-motion`.

The glyph resolve is attribute CSS rather than a utility; see
[Glyph resolve](motion-resolve.md).
