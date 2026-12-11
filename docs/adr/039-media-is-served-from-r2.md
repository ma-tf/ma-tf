# ADR 039: Media Is Served from R2

All media (images, video and sound) lives in the `ma-tf` R2 bucket and is
served from `cdn.m4t.tf` (`CDN_BASE` in `src/lib/cdn.ts`), never from `public/`
or `src/assets/`, so no media is committed and none ships in a deploy. The cost
is that media is not versioned with the code that names it.

Two exceptions stay in `public/`:

- `favicon.png`: browsers and the markdown views request it at the site root.
- Fonts, and anything else a browser fetches with CORS: `cdn.m4t.tf` sends no
  CORS header, so a font or a WebGL texture from it is rejected.

## Uploading

Upload with your own Cloudflare login, for example
`wrangler r2 object put ma-tf/<dir>/<name>.ogg --file <file> --content-type audio/ogg --remote`.
Upload before any code requests the URL: the CDN caches a 404 for four hours,
and only a cache purge clears it.
