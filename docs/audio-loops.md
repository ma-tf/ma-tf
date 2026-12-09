# Loop sounds

Two sounds loop while their motion runs and ring out when it ends. Each file is
the loop followed by its release: stopping a loop lets the current pass finish
and play on into the rest of the file, so the release is part of the asset, not
a fade. A loop never yields its voice to a one-shot, but its ring-out can.

## Resolve loop

`misc/resolve.ogg` loops while a [glyph resolve](motion-resolve.md) runs. It is
the whole of `typewrite.wav` (not `resolve.wav`: the sources are crossed) at
−18 dB, mono, `-q:a 2`, 24 kHz (~12 KB). The
clicks carry 3% of their energy above 8 kHz, which 16 kHz would drop; 24 kHz
keeps it to 12 kHz. The gain is baked in so one `VOLUME` serves every sound:
the loop then measures −39.0 LUFS, 1.2 dB under `typewrite.ogg`'s −37.8. The
loop ends at sample 6,002 at 24 kHz (12,004 in the source, 0.25008s); the seam
step is 1.2 times the median step, against 7.2 at the 99th percentile. Its
release holds a louder burst near 0.4s.

A resolve releases its hold one loop pass before its last letter is due to
settle, so the pass in progress ends near the sweep's end and the tail rings
out past it. The schedule is fixed once the sweep starts, which is why the
release time is set after `afterFlight` rather than at the first scramble. A
resolve shorter than one pass releases at once: one pass, then the ring-out.

When the title sweep reaches the next title it releases its hold and takes a
new one, so that title gets a fresh pitch while the last rings out. A hovered
title settles early but does not move the release: if it was the last title,
the loop stops when the earlier letters settle instead. The release time
ignores [detune](audio-entrance.md#pitch), which shifts a pass by up to 12%. A
title sweep plays about three passes before its release; a fragment, five to
seven.

## Typewriter loop

`misc/typewrite.ogg` loops while [typing](motion-projects.md#typewriter-sequence)
runs. It is the whole of `resolve.wav`, encoded mono, 16 kHz, `-q:a 2` (~8 KB),
untrimmed: the first 0.29s is the loop and the rest is its 1.4s release. The
energy sits below 4 kHz, and `-b:a 16k` drifts the band levels twice as far
from the source. The loop ends at sample 4,645 at 16 kHz (13,935 in the 48 kHz
source), where the body's note-off meets the start near zero with a matching
slope: the seam step is below the body's median step. Vorbis adds no padding;
the file decodes to the source's exact length.

Each element takes its own hold, so the `/projects` descriptions each get a
new pitch while the last rings out.

## Silence

Both loops need user activation, so a direct landing on `/` has a silent title
sweep unless the visitor acts first. Homepage fragments still type under
`data-motion`, silently. On `/` each fragment, about every 6s, types with one
loop and then resolves with the other, so each sounds about ten times a minute.
