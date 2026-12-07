# Header music

`header-audio` loops `music/bg_2.ogg` through Web Audio after a 48-sample
raised-cosine fade on the decoded buffer, and starts `bg3.ogg` and `bg4.ogg` in
turn every 15s on the audio clock, through the same gain. The header island is
persisted, so the music carries across client-router navigations
([ADR 027](adr/027-client-router-keeps-the-music-playing.md)).

Unless `audio-paused` is set in localStorage, the player calls `play()` on mount.
Browsers keep the `AudioContext` suspended until the first user activation, so
the first `pointerdown` or `keydown` outside `[data-header-audio]` calls `play()`
again.

## Play tab

`PlayTab` (`src/components/play-tab.tsx`) is a stone tab stamped "▶ PLAY" that
slides out from under the header audio plate when playback is refused: the
music is wanted but the context is not running. It waits 800ms first, so it
never shows when autoplay succeeds, and it slides back in as soon as the context
runs, whichever gesture started it. Clicking it calls `play()` directly, since
the unlock listener skips targets inside `[data-header-audio]`.

The tab is cut from `misc/mobiletopchrome.png` on R2 with an SVG clip path. It
slides on `translate-y` over 150ms with no transition under
`prefers-reduced-motion`. While retracted it is `inert` and `aria-hidden`; out,
it is a button named "Play music". It has no dismiss control: any gesture on the
page starts the music and retracts it.
