# Audio

Sound effects are short, mono, 16 kHz Vorbis; the flight sound is stereo
44.1 kHz, the resolve loop 24 kHz ([Loop sounds](audio-loops.md)). Music is
stereo 48 kHz Vorbis q4. The one-shots are trimmed below −60 dB.

## Encoding a sound effect

Run this outside the repo: the source WAV never ships, only the `.ogg`.

```sh
ffmpeg -y -i camera.wav -c:a libvorbis -compression_level 10 \
  -b:a 16k -ac 1 -ar 16000 -vn camera.ogg
```

Name `libvorbis` explicitly: the native `vorbis` fallback is experimental and
ignores `-compression_level`.

`blog/bird.ogg`, `misc/rock.ogg` and `photography/camera.ogg` carry this encode's
signature: Ogg Vorbis, mono, 16 kHz, ~16 kbps nominal (~39 kbps effective), one
to one and a half seconds, 6–7 KB each. A new effect that lands far off that
shape is either too long or was encoded with different flags.

## Uploading

Every sound lives on the `ma-tf` R2 bucket under `misc/`. Upload one with
`wrangler r2 object put ma-tf/misc/<name>.ogg --file <file> --content-type audio/ogg --remote`.
Do not request a URL before its upload: the CDN caches a 404 for four hours,
and only a cache purge clears it. To replace a sound, encode, upload and point
`SOUND_URLS` in `sfx.ts` at it; call sites and attributes stay.

## Interaction sound

A sound that does not go through `playSfx()` (pigeon, cameras, rock ball) is a
clip from `sfxClip()`: it stays silent while muted, a mute cuts it mid-play, a
failed load is swallowed, and `SFX_VOLUME` in `sfx.ts` scales it with every
other effect. That constant is the master level for sound effects; music has
its own.

`html[data-switching]` sets `--open-delay` while a home title is open and just
after it closes (`src/features/home/runtime/switch.ts`); a `data-sfx-settle`
host waits for it so the sound lands with the delayed open transition.

A `hover` repeated at the same pointer position is ignored because browsers
re-fire it after a view transition without the pointer moving.

## Entrance sound

`misc/fade-up.ogg` is the sound-effect encode of the source's first 0.2s: the
rest sits below −60 dB. It is about 3.9 KB, most of it the Vorbis header.

It answers only `fadeUpFade`, so an element sounds once even when
`fade-move-delay-*` starts its move later. A revisit finishes the entrances at
zero duration and the browser still fires `animationstart` for each, so the
sound goes through `gateEntrance` with `declined: "drop"`, which drops it then
and again if a skip lands before the flight does. The fold's
`[data-fold="below"]`, `[data-fold="revealed"]` and `[data-fold="settled"]` set
`animation: none`, so no event fires ([Reveal and the fold](motion-reveal.md)).

During a [sphere flight](motion-transitions.md#entrances) the entrances are paused,
but a fade-up with no delay still fires `animationstart` before landing; those
collapse into one sound on landing.

On `/projects` the title and section links fade up from 600ms, then the rows
start 32 timed fade-ups 50–100ms apart between 850 and 2900ms when all are on
screen; a row settled off screen starts none. The 80ms merge turns the rows'
into about 18 sounds, roughly one every 100ms, each 0.2s long, so two overlap
at most.

## Flight sound

`misc/strange-bells.ogg` is stereo 44.1 kHz, 14.4s, so a flight of 900–2800ms
([Flight route and card](motion-flight-route.md)) hears only its start. It fades
over the last 600ms to silence at landing, and runs through a convolver loaded
with `misc/plate-reverb.ogg` (stereo 48 kHz) at 40% wet, so the tail rings on.

```sh
ffmpeg -i bells.wav -c:a libvorbis -q:a 6 strange-bells.ogg
ffmpeg -i plate.wav -ar 48000 -c:a libvorbis -q:a 6 plate-reverb.ogg
```

## Header music

Browsers keep the `AudioContext` suspended until the first user activation, so
the mount-time `play()` usually fails and the first `pointerdown` or `keydown`
retries it. The music carries across client-router navigations because the
header island is persisted
([ADR 027](adr/027-client-router-keeps-the-music-playing.md)).

### Enter starts the music

The greeting's Enter calls `startMusic()` (`src/lib/client/music.ts`) inside
its click, so the music starts within that user activation. A mounted header
answers the `music:start` event and plays at once; on `/greeting`, where there
is no header, the call primes a resumed `AudioContext` that the header adopts
when it mounts after the navigation. Both respect `audio-paused`.

## Flicker sound

`misc/flicker-computachat-fade.ogg` plays for every `flickerIn` entrance and
follows the fade-up's rules, detune included. It is the first 0.4s of
`Computachat 2.wav` with a 0.1s fade-out, mono, 24 kHz, `-q:a 2` (~6 KB): 4% of
its energy sits above 8 kHz.

## Placeholders

`misc/placeholder-preview-*.ogg` are deliberately harsh synth stand-ins for
`previewOpen` and `previewClose`, awaiting real sounds. Both are muted for now:
`SILENCED` in `sfx.ts` neither fetches nor plays them.
