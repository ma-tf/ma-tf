# ADR 038: Sounds Are Encoded as Small Ogg Vorbis

Every sound is Ogg Vorbis, encoded as small as it stays clean. Effects are mono,
16 kHz, 16 kbps; only a sound that needs more gets more. Each file carries its
own gain, so one volume serves every sound, and a loop file is the loop
followed by its release. Source WAVs never ship; only the `.ogg` does, from R2
([ADR 039](039-media-is-served-from-r2.md)).

## Encoding

Run this outside the repo:

```sh
ffmpeg -y -i camera.wav -c:a libvorbis -compression_level 10 \
  -b:a 16k -ac 1 -ar 16000 -vn camera.ogg
```

Name `libvorbis` explicitly: the native `vorbis` fallback is experimental and
ignores `-compression_level`. A stereo effect needs `-b:a 32k`, as 16 kbps
fails for two channels. Keep a file with energy above 8 kHz at 24 kHz and list
its rate in `SAMPLE_RATES` in `sfx.ts`.

The flight bells and the plate reverb are encoded by quality, the reverb at
48 kHz:

```sh
ffmpeg -i bells.wav -c:a libvorbis -q:a 6 strange-bells.ogg
ffmpeg -i plate.wav -ar 48000 -c:a libvorbis -q:a 6 plate-reverb.ogg
```

To replace a shared effect, upload it
([ADR 039](039-media-is-served-from-r2.md#uploading)) and point `SOUND_URLS` in
`sfx.ts` at it; call sites and attributes stay.
