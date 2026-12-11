# Audio

## Encoding a sound effect

Run this outside the repo: the source WAV never ships, only the `.ogg`.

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

## Uploading

Upload with
`wrangler r2 object put ma-tf/<dir>/<name>.ogg --file <file> --content-type audio/ogg --remote`.
Do not request a URL before its upload: the CDN caches a 404 for four hours,
and only a cache purge clears it. To replace a shared effect, upload it and
point `SOUND_URLS` in `sfx.ts` at it; call sites and attributes stay.
