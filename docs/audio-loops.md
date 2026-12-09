# Loop sounds

Each loop file is the loop followed by its release: stopping a loop lets the
current pass finish and play on into the rest of the file, so the release is
part of the asset, not a fade.

## Resolve loop

`misc/resolve.ogg` loops while a [glyph resolve](motion-home.md#glyph-resolve) runs. It is
the whole of `typewrite.wav` (not `resolve.wav`: the sources are crossed) at
−18 dB, mono, `-q:a 2`, 24 kHz (~12 KB). The
clicks carry 3% of their energy above 8 kHz, which 16 kHz would drop; 24 kHz
keeps it to 12 kHz. The gain is baked in so one `VOLUME` serves every sound:
the loop then measures −39.0 LUFS, 1.2 dB under `typewrite.ogg`'s −37.8. The
loop ends at sample 6,002 at 24 kHz (12,004 in the source, 0.25008s); the seam
step is 1.2 times the median step, against 7.2 at the 99th percentile. Its
release holds a louder burst near 0.4s.

A resolve releases its hold one loop pass before its last letter is due to
settle, so the tail rings out past the sweep's end. The schedule is fixed once
the sweep starts, which is why the release time is set when `resolveGlyphs` is
called rather than at the first scramble: for the titles, when the flight lands;
for a fragment, when its typing ends. A title hovered before the sweep starts
drops out of it, and the release counts from the letters left; one hovered
during the sweep settles early but does not move the release. The release time
ignores detune, which shifts a pass by up to 12%. A title sweep plays about
three passes before its release; a fragment, five to seven.

## Typewriter loop

`misc/typewrite.ogg` loops while [typing](motion-reveal.md#projects-entrance)
runs. It is the whole of `resolve.wav`, encoded mono, 16 kHz, `-q:a 2` (~8 KB),
untrimmed: the first 0.29s is the loop and the rest is its 1.4s release. The
energy sits below 4 kHz, and `-b:a 16k` drifts the band levels twice as far
from the source. The loop ends at sample 4,645 at 16 kHz (13,935 in the 48 kHz
source), where the body's note-off meets the start near zero with a matching
slope: the seam step is below the body's median step. Vorbis adds no padding;
the file decodes to the source's exact length.

## Silence

Both loops need user activation, so a direct landing on `/` has a silent title
sweep unless the visitor acts first. Homepage fragments type and resolve with
sound under any `data-motion`; only reduced motion silences them. Overlapping
holds share one loop (`holdLoop` in `sfx.ts`). A loop that is not sounding,
because it came before activation or the file's decoding, its context never
resumed, or a mute cut it, is retried by the next hold, so a long run of holds
recovers without waiting for every hold to release. On `/` each fragment, about
every 6s, types with one loop and then resolves with the other, so each sounds
about ten times a minute.
