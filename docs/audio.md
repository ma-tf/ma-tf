# Audio

Sound effects are short, mono, 16 kHz Vorbis; the [flight sound](audio-flight.md)
is stereo, the resolve 24 kHz. The [entrance sound](audio-entrance.md) plays
with each fade-up; [loops](audio-loops.md) with resolves and typing. Music is
stereo 48 kHz Vorbis q4. The header music and its play tab are in
[Header music](audio-music.md). The one-shots are trimmed below −60 dB.

## Encoding a sound effect

Run this outside the repo: the source WAV never ships, only the `.ogg`.

```sh
ffmpeg -y -i camera.wav -c:a libvorbis -compression_level 10 \
  -b:a 16k -ac 1 -ar 16000 -vn camera.ogg
```

| Flag                    | Effect                                                                                                     |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `-y`                    | Overwrite the output without prompting                                                                     |
| `-c:a libvorbis`        | Name the encoder explicitly; the native `vorbis` fallback is experimental and ignores `-compression_level` |
| `-compression_level 10` | Slowest libvorbis search, smallest output                                                                  |
| `-b:a 16k`              | Nominal 16 kbps                                                                                            |
| `-ac 1`                 | Mono                                                                                                       |
| `-ar 16000`             | 16 kHz; ample for one-shot effects                                                                         |
| `-vn`                   | Drop any video stream                                                                                      |

## Shipped profile

`blog/bird.ogg`, `misc/rock.ogg` and `photography/camera.ogg` carry this encode's
signature: Ogg Vorbis, mono, 16 kHz, ~16 kbps nominal (~39 kbps effective), one
to one and a half seconds, 6–7 KB each. A new effect that lands far off that
shape is either too long or was encoded with different flags.

## Interaction sound

`src/lib/sfx.ts` plays every interaction sound from R2 under `misc/`. It
ignores the music volume and still plays under reduced motion. The header's
`SfxToggle` mutes it; a sound that does not go through `playSfx()` (pigeon,
cameras, rock ball) must check `isSfxMuted()` itself. Music is unaffected.

### The `data-sfx` contract

Mark an element with space-separated tokens, matching only the triggers that
animate it:

| Token   | Plays when                                                                     |
| ------- | ------------------------------------------------------------------------------ |
| `hover` | A mouse or pen pointer enters; moves between descendants and touch are skipped |
| `focus` | `:focus-visible` focus enters the element or a descendant                      |
| `click` | The element is clicked, including by keyboard activation                       |
| `leave` | The pointer or focus leaves an element it entered, as `hover` or `focus`       |

`data-sfx-enter`, `data-sfx-leave` and `data-sfx-max` pick and cap the sound.
A host with `data-sfx-settle` waits for the `--open-delay` custom property
before its enter sound and skips it if the pointer has left by then:
`html[data-switching]` sets that delay while a home title is open and just
after it closes (`src/features/home/runtime/switch.ts`), so the sound lands
with the delayed open transition.

A `hover` repeated on the same element at the same pointer position is ignored:
browsers re-fire it after a view transition without the pointer moving.

Call `playSfx()` directly only where an attribute cannot express the trigger,
such as `useSfxOnChange` for dialogs that open and close by any route.

### Replacing the sound

Encode it as above, [upload it](audio-entrance.md#uploading) and point `SOUND_URLS` in
`sfx.ts` at it. Call sites and attributes stay.
