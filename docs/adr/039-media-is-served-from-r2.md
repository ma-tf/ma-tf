# ADR 039: Media Is Served from R2

All media (images, video and sound) lives in the `ma-tf` R2 bucket and is
served from `cdn.m4t.tf` (`CDN_BASE` in `src/lib/cdn.ts`), never from `public/`
or `src/assets/`, so no media is committed and none ships in a deploy. The cost
is that media is not versioned with the code that names it.

Two exceptions stay in `public/`:

- `favicon.png`: browsers and the markdown views request it at the site root.
- Fonts and WebGL textures. CORS for `cdn.m4t.tf` is set at the edge: a
  zone response-header Transform Rule echoes an allowed `Origin` (`m4t.tf`,
  the Neocities mirror `ma-tf.neocities.org` and its new name
  `xn--6t8h.neocities.org`, local and Tailscale dev hosts)
  after the cache. The cache keys by URL alone and ignores `Vary: Origin`, so
  the bucket's own CORS rule cannot be relied on. Add a new origin to both.

## Uploading

Upload with your own Cloudflare login, for example
`wrangler r2 object put ma-tf/<dir>/<name>.ogg --file <file> --content-type audio/ogg --remote`.
Upload before any code requests the URL: the CDN caches a 404 for four hours,
and only a cache purge clears it.
