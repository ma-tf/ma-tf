# Projects entrance

`/projects` plays its page-load entrance in phases, each starting once the last
item of the one before has finished. Every project row plays, including those
below the fold: the rows carry no `data-fold` ([Reveal trigger](motion-reveal.md)).

| Phase | Parts                                                     | Starts at (ms) | Spacing                 |
| ----- | --------------------------------------------------------- | -------------- | ----------------------- |
| 1     | Separators and empty tag boxes, interleaved top to bottom | 800            | 50ms, one shared count  |
| 2     | Row numbers (`animate-fade-up`)                           | 2250           | 50ms                    |
| 3     | Project titles (`animate-fade-up-24`)                     | 2650           | 50ms                    |
| 4     | Descriptions type in                                      | 3050           | each when the last ends |
| 4a    | A row's tag text (`animate-fade-up`)                      | its row typed  | 50ms within the row     |

A tag's `li` carries the box's entrance, its inner box the hover lift (the
entrance's filled `translate` would override a lift on the same element), and
an innermost span the text's entrance; the text is there from the start, so
the empty box already holds its final size. A separator is its own absolutely
placed line over the row's transparent border, so it flickers in without
fading the row's content.

A description holds hidden until 3050ms with `animate-fade-up-0/0`, so its
text never shows before the script hides it; typing changes only opacity, so
it keeps its final size.

The next description starts as soon as one ends; the tag text does not hold it
up. The row gates its tag text on its description in CSS, through
`.typewriter-active` and `data-typewriter-done`, so the text's entrance
restarts once the row is typed, its 3050ms base dropped.

## Typewriter sequence

The typewriter types every `[data-typewriter]` on the page one after another,
counting the first delay from a flight's landing. It sets
`data-typewriter-done` on each target as it finishes so CSS can follow the
sequence. Each target loops the [typewriter sound](audio-loops.md#typewriter-loop).

## Gates

- Reduced motion, `data-motion="skipped"` and `data-motion="revisit"` show
  every part at once.
- A skip during the sequence marks every description done, so every tag shows
  its text ([ADR 019](adr/019-replay-motion-control.md)).
- During a sphere flight every phase waits for landing
  ([Entrances](motion-sideways.md#entrances)).
- Without JavaScript no text waits on a script: the descriptions and the tag
  text show from 3050ms.
