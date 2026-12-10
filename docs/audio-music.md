# Header music

Browsers keep the `AudioContext` suspended until the first user activation, so
the mount-time `play()` usually fails and the first `pointerdown` or `keydown`
retries it. The music carries across client-router navigations because the
header island is persisted
([ADR 027](adr/027-client-router-keeps-the-music-playing.md)).

## Enter starts the music

The greeting is the only place without music. While it shows, the header skips
autoplay and the any-gesture start. Enter calls `startMusic()`
(`src/lib/client/music.ts`) inside its click: a mounted header plays at once;
on `/greeting` it primes a resumed `AudioContext` the header adopts after the
navigation. Both respect `audio-paused`.
