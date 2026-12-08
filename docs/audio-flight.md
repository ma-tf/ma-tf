# Flight sound

`misc/flight.ogg` on R2 plays on every sphere flight: forward, back, sideways
and the section pan ([Page transitions](motion-transitions.md)). It is stereo 48 kHz Vorbis: the
source from 0.3s in to its end, 3.1s with no added fade.

`startFlight` calls `wakeSfx()` when it plans a flight, so the `AudioContext` has
started by the time the cards fly, then `playSfx("flight")` once the first
card's animation is `ready`, so the sound starts with the motion; a flight
interrupted before that stays silent. The sound outlasts the flight, which runs
900–2800ms by its route ([Flight route and timing](motion-flight-route.md)), and follows the same mute, user activation and voice rules as every
other [interaction sound](audio.md). A navigation with no flight, as under
reduced motion, plays nothing.

`sfx.ts` decodes it at 48 kHz; the other sounds decode at 16 kHz.

## Encoding

```sh
ffmpeg -y -channel_layout stereo -ss 0.3 -i flight.wav \
  -c:a libvorbis -q:a 6 flight.ogg
```
