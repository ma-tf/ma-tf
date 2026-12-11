# Audio

Sound effects are short, mono, 16 kHz Vorbis; the flight sound is stereo
44.1 kHz, the resolve loop 24 kHz. Music is stereo 48 kHz Vorbis q4. The
one-shots are trimmed below −60 dB.

## Encoding a sound effect

Run this outside the repo: the source WAV never ships, only the `.ogg`.

```sh
ffmpeg -y -i camera.wav -c:a libvorbis -compression_level 10 \
  -b:a 16k -ac 1 -ar 16000 -vn camera.ogg
```

Name `libvorbis` explicitly: the native `vorbis` fallback is experimental and
ignores `-compression_level`. A stereo effect such as `misc/pill.ogg` needs
`-b:a 32k`, as 16 kbps fails for two channels.

It gives 6–7 KB for one to one and a half seconds; a new effect far off that
shape is too long or was encoded with different flags.

## Uploading

Sounds live on the `ma-tf` R2 bucket: shared effects under `misc/`, music under
`music/`, and a feature's own sound under its section, such as
`blog/bird.ogg` and `photography/camera.ogg`. Upload one with
`wrangler r2 object put ma-tf/<dir>/<name>.ogg --file <file> --content-type audio/ogg --remote`.
Do not request a URL before its upload: the CDN caches a 404 for four hours,
and only a cache purge clears it. To replace a shared effect, upload it and
point `SOUND_URLS` in `sfx.ts` at it; call sites and attributes stay.

## Interaction sound

A sound that does not go through `playSfx()` (pigeon, cameras, rock ball) is a
clip from `sfxClip()`, so it obeys mute and `SFX_VOLUME`, the master level for
effects; music has its own.

A `data-sfx-settle` host waits for `--open-delay`, set by
`html[data-switching]` around a home title opening, so the sound lands with the
delayed open transition.

A `hover` repeated at the same pointer position is ignored because browsers
re-fire it after a view transition without the pointer moving.

`SILENCED` in `sfx.ts` neither fetches nor plays the placeholder preview sounds.

## Entrance sound

`misc/fade-up.ogg` answers only `fadeUpFade`, so an element sounds once even
when `fade-move-delay-*` starts its move later. A revisit finishes the
entrances at zero duration and the browser still fires `animationstart` for
each, so the sound goes through `gateEntrance` with `declined: "drop"`, which
drops it then and again if a skip lands before the flight does. The fold's
states set `animation: none`, so no event fires
([Reveal and the fold](motion-reveal.md#the-fold)).

During a [sphere flight](motion-flight.md#entrances) the entrances are paused,
but a fade-up with no delay still fires `animationstart` before landing; those
collapse into one sound on landing. The 80ms merge keeps a run of fade-ups to
about one sound every 100ms.

`misc/flicker-computachat-fade.ogg` plays for every `flickerIn` entrance and
follows the fade-up's rules, detune included. It is 24 kHz because 4% of its
energy sits above 8 kHz.

## Loop sounds

Each loop file is the loop followed by its release: stopping a loop lets the
current pass finish and play on into the rest of the file, so the release is
part of the asset, not a fade. The sources are crossed: `misc/resolve.ogg` is
encoded from `typewrite.wav` and `misc/typewrite.ogg` from `resolve.wav`. The
gain is baked in so one `VOLUME` serves every sound.

A [glyph resolve](motion-home.md#glyph-resolve) releases its hold one loop pass
before its last letter settles, so the tail rings out past the sweep. The
schedule is fixed once the sweep starts, so the release is set when
`resolveGlyphs` is called, not at the first scramble: for titles when the
flight lands, for a fragment when its typing ends.

Both loops need user activation, so a direct landing on `/` has a silent title
sweep unless the visitor acts first. Overlapping holds share one loop
(`holdLoop`); a loop that is not sounding is retried by the next hold.

## Flight sound

`misc/strange-bells.ogg` is 14.4s, so a flight ([Timing](motion-flight.md#timing))
hears only its start. It fades over the last 600ms to silence at landing, and
runs through a convolver loaded with `misc/plate-reverb.ogg` at 40% wet, so the
tail rings on.

```sh
ffmpeg -i bells.wav -c:a libvorbis -q:a 6 strange-bells.ogg
ffmpeg -i plate.wav -ar 48000 -c:a libvorbis -q:a 6 plate-reverb.ogg
```

A click in a `data-sfx~="press"` host plays a random `misc/click1`–`4.ogg`
through the same reverb; a new click fades out the one still sounding.

## Header music

Browsers keep the `AudioContext` suspended until the first user activation, so
the mount-time `play()` usually fails and the first `pointerdown` or `keydown`
retries it. The music carries across client-router navigations because the
header island is persisted
([ADR 027](adr/027-client-router-keeps-the-music-playing.md)).

The greeting is the only place without music: while it shows, the header skips
both starts. Enter calls `startMusic()` (`src/lib/client/music.ts`) inside its
click: a mounted header plays at once; on `/greeting` it primes a resumed
`AudioContext` the header adopts after the navigation. Both respect
`audio-paused`.
