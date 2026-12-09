# Entrance sound

`misc/fade-up.ogg` plays when an `animate-fade-up-*` entrance starts. It is the
sound-effect encode in [Audio](audio.md) of the source's first 0.2s: the rest
of the source sits below −60 dB. It is about 3.9 KB, most of it the Vorbis
header.

## Trigger

`src/lib/client/entrance-sfx.ts` binds per page through `onEveryPage`
([ADR 027](adr/027-client-router-keeps-the-music-playing.md)). It answers only
`fadeUpFade`, the fade half of the entrance, so an element sounds once even
when `fade-move-delay-*` starts its move later.

It stays silent when:

- `entranceDeclined()` is true. A revisit finishes the entrances at zero
  duration, and the browser still fires `animationstart` for each of them.
- The fade has zero duration, as with the `/projects` descriptions'
  `animate-fade-up-0/0` hold ([Projects entrance](motion-projects.md)).
- The fold cancelled the entrance: `[data-fold="below"]` and
  `[data-fold="revealed"]` set `animation: none`, so no event fires
  ([Reveal trigger](motion-reveal.md)).

During a [sphere flight](motion-sideways.md#entrances) the entrances are paused,
but a fade-up with no delay still fires `animationstart` before landing. Those
collapse into one sound on landing; a delayed one fires after landing and plays
as usual.

## Projects stagger

`/projects` starts 32 timed fade-ups 50–100ms apart between 850 and 2900ms.
The 80ms merge turns them into about 18 sounds, roughly one every 100ms, each
0.2s long, so two overlap at most.

## Pitch

The fade-up and both [loops](audio-loops.md) start each voice at a random fixed
detune, so overlapping fade-ups, and successive loops, differ in pitch.
Interaction sounds keep their pitch.

## Uploading

Every sound lives on the `ma-tf` R2 bucket under `misc/`. Upload one with
`wrangler r2 object put ma-tf/misc/<name>.ogg --file <file> --content-type audio/ogg --remote`.
Do not request a URL before its upload: the CDN caches a 404 for four hours,
and only a cache purge clears it.
