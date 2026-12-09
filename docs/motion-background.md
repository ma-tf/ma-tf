# Still life background

Per-page scroll choreography is passed as props from each page's `.astro` file,
not set in `StillLifeBackground`.

`about`, `contact` and `privacy` carry no scroll parallax of their own: the
still life is the only scroll frame on those pages, and their `<section>` stays
a plain container so the card copy and corner brackets never drift apart.

## Drip

The drip canvas sits inside the still-life parallax positioner, so pointer and
scroll drift keep it pinned to the mushroom cap.

Refraction samples composite crops (`public/still-life-drip-light.webp`,
`-dark.webp`) rather than the CDN art, because `cdn.m4t.tf` sends no
`Access-Control-Allow-Origin` and WebGL rejects non-CORS uploads. Regenerate the
crops whenever the still-life art changes: composite the six layers in z-order
with ImageMagick, inverting only the `dark:invert` layers over the dark
background.

## Footer overlap contract

The footer is in-flow below 768px (roughly 390px tall on mobile) and a fixed
16px overlay at desktop widths. The `about`, `contact` and `privacy` scroll-hero
pages pad their card row with `py-12` at desktop widths; keep that padding above
the footer's height when restyling. The scroll-hero shell uses static small
viewport units (`svh`), not `dvh`, so collapsing mobile browser chrome cannot
reflow the page.
