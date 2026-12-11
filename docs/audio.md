# Audio

## Encoding a sound effect

Run this outside the repo: the source WAV never ships, only the `.ogg`.

```sh
ffmpeg -y -i camera.wav -c:a libvorbis -compression_level 10 \
  -b:a 16k -ac 1 -ar 16000 -vn camera.ogg
```

Name `libvorbis` explicitly: the native `vorbis` fallback is experimental and
ignores `-compression_level`. A stereo effect needs `-b:a 32k`, as 16 kbps
fails for two channels.

`misc/flicker-computachat-fade.ogg` is 24 kHz because 4% of its energy sits
above 8 kHz, which 16 kHz would cut.

## Uploading

Upload with
`wrangler r2 object put ma-tf/<dir>/<name>.ogg --file <file> --content-type audio/ogg --remote`.
Do not request a URL before its upload: the CDN caches a 404 for four hours,
and only a cache purge clears it. To replace a shared effect, upload it and
point `SOUND_URLS` in `sfx.ts` at it; call sites and attributes stay.

## Interaction sound

A `data-sfx-settle` host waits for `--open-delay`, set by
`html[data-switching]` around a home title opening, so the sound lands with the
delayed open transition.

A `hover` repeated at the same pointer position is ignored because browsers
re-fire it after a view transition without the pointer moving.

`SILENCED` in `sfx.ts` holds placeholder preview sounds: wired up, but neither
fetched nor played until real sounds replace them.

## Entrance sound

`misc/fade-up.ogg` answers only `fadeUpFade`, so an element sounds once even
when `fade-move-delay-*` starts its move later. A revisit finishes the
entrances at zero duration and the browser still fires `animationstart` for
each, so those are ignored; a skip that lands before the flight drops the
sound too. The fold's states set `animation: none`, so no event fires
([Reveal and the fold](motion-reveal.md#the-fold)).

During a [sphere flight](motion-flight.md#entrances) the entrances are paused,
but a fade-up with no delay still fires `animationstart` before landing; those
collapse into one sound on landing.

## Loop sounds

Each loop file is the loop followed by its release: stopping a loop lets the
current pass finish and play on into the rest of the file, so the release is
part of the asset, not a fade. The sources are crossed: `misc/resolve.ogg` is
encoded from `typewrite.wav` and `misc/typewrite.ogg` from `resolve.wav`. The
gain is baked in so one `VOLUME` serves every sound.

A [glyph resolve](motion-home.md#glyph-resolve) releases its hold one loop pass
before its last letter settles, so the tail rings out past the sweep. The
schedule is fixed once the sweep starts, so the release is set when
`resolveGlyphs` is called, not at the first scramble.

Both loops need user activation, so a direct landing on `/` has a silent title
sweep unless the visitor acts first.

## Flight sound

`misc/strange-bells.ogg` is far longer than a flight
([Timing](motion-flight.md#timing)), which hears only its start; it fades to
silence at landing and the plate reverb carries the tail on.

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

The greeting is the only place without music. Enter calls `startMusic()` inside
its click because that click is the user activation: on `/greeting` it primes a
resumed `AudioContext` that the header adopts after the navigation.
