# CSS animation utilities

Defined in `src/styles/global.css`.

| Utility                  | Kind               | Notes                                                                                                                                                                  |
| ------------------------ | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `animate-fade-in`        | Page-load entrance | `flickerIn`; consumes `--delay`.                                                                                                                                       |
| `animate-fade-up-*`      | Page-load entrance | Distance in px then optional `/duration` (`animate-fade-up-32/300`). `fadeUpFade` starting plays the [entrance sound](audio-entrance.md).                              |
| `animate-reveal-*`       | Scroll reveal      | Optional duration in ms (`animate-reveal-300`). Hidden under `@media (scripting: enabled)` until revealed. No call sites: entrances reach the reveal through the fold. |
| `animate-fade-in-scroll` | Scroll reveal      | `animation-timeline: view()`. Currently no call sites.                                                                                                                 |
| `animation-delay-*`      | Delay token        | Sets `--delay` in ms; consumed by all of the above.                                                                                                                    |
| `animation-stagger-*`    | Delay token        | Sets `--entrance-stagger`, added to the delay and inherited by descendants, so one class on a list item offsets its whole sequence.                                    |
| `fade-move-delay-*`      | Delay token        | Offsets only the `animate-fade-up-*` move half.                                                                                                                        |
| `animate-icon-peek`      | Icon choreography  | Applied `motion-safe:`, so it is silent under reduced motion.                                                                                                          |

`animate-rock-roll` is the error-page ball; its length matches `rock.ogg`.

Every entrance and reveal utility disables itself under
`prefers-reduced-motion: reduce`. `animate-icon-peek`, `animate-icon-crossfade`,
the typewriter caret and shadcn's `shimmer` (the Ask status label) are exempt
from [ADR 011](adr/011-motion-timing-budget.md); `shimmer` is not gated by
`data-motion`.

The glyph resolve is attribute CSS rather than a utility; see
[Glyph resolve](motion-resolve.md).
