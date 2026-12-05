# Projects entrance

`/projects` plays its page-load entrance in phases, each starting once the one
before has had its beat. The title and section navigation flicker in
(`animate-fade-in`) at 600ms and 650ms. Every project row plays, including those below the
fold: the rows carry no `data-fold` ([Reveal trigger](motion-reveal.md)).

| Phase | Parts                                                     | Starts at (ms) | Spacing                 |
| ----- | --------------------------------------------------------- | -------------- | ----------------------- |
| 1     | Separators and empty tag boxes, interleaved top to bottom | 800            | 50ms, one shared count  |
| 2     | Row numbers (`animate-fade-up`)                           | 2250           | 50ms                    |
| 3     | Project titles (`animate-fade-up-24`)                     | 2650           | 50ms                    |
| 4     | Descriptions type in                                      | 3050           | each when the last ends |
| 4a    | A row's tag text (`animate-fade-up`)                      | its row typed  | 50ms within the row     |

Phases 1 to 3 are CSS delays: a phase base (`animation-delay-*`) plus the
item's place in its phase (`animation-stagger-*`, 50ms steps, from
`PROJECT_ENTRANCE_STAGGERS` in `src/features/projects/projects.tsx`). Each
phase starts once the last item of the one before has finished. Phase 1 is
one count down the page: a separator (`animate-fade-in`), then each empty box
(`animate-fade-up`) of the row below it, then the next separator, so the page
passes each separator and box its step in that count, and each box its
position in its row. A tag's `li` carries the box's entrance, its
inner box the hover lift (the entrance's filled `translate` would override a
lift on the same element), and an innermost span the text's entrance; the
text is there from the start, so the empty box already holds its final size. A
separator is its own absolutely placed line over the row's transparent border,
so it flickers in without fading the row's content.

Phase 4 is the typewriter (`src/lib/typewriter.ts`) at 6ms a character,
without a caret: each description carries `data-typewriter` and a
`data-typewriter-delay` of 3050. A description holds hidden until 3050ms with
`animate-fade-up-0/0`, so its text never shows before the script hides it;
typing changes only opacity, so it keeps its final size.

The next description starts as soon as one ends; the tag text does not hold
it up. The row (`group/project`) gates its tag text on the description: while
it is `.typewriter-active` without `data-typewriter-done` the text has no
entrance and stays transparent, and once it is typed the text's
`animate-fade-up` starts afresh at its 50ms row stagger, its 3050ms base
dropped. With no typewriter running, the text plays its plain entrance at
3050ms plus that stagger.

## Typewriter sequence

`startTypewriter` types every `[data-typewriter]` on the page one after
another, in document order. It hides them all at once, waits the first
target's `data-typewriter-delay` (ms, default 0) counted from a flight's
landing through `afterFlight`, and shows a caret unless a target sets
`data-typewriter-caret="off"`. It sets `data-typewriter-done` on each target
as it finishes, so CSS can follow the sequence. The `/developers` paragraph is
a sequence of one with a 4100ms delay.

## Gates

- Reduced motion, `data-motion="skipped"` and `data-motion="revisit"` show
  every part at once: the CSS entrances end or stop, and `startTypewriter`
  declines, leaving the text visible.
- A skip during the sequence finishes the whole typing sequence at once and
  marks every description done, so every tag shows its text
  ([ADR 019](adr/019-replay-motion-control.md)).
- During a sphere flight every phase waits for landing
  ([Entrances](motion-sideways.md#entrances)).
- Without JavaScript no text waits on a script: the descriptions and the tag
  text show from 3050ms.
