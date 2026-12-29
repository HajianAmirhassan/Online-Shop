Seed assets of the site configuration (copied into the media folder the first time the site config is seeded).

- `logo.png` is `docs/brand/logo.png` (the shop's logo, 840x192, transparent, light lettering for the dark header).
- `favicon-512.png` is the logo's emblem on the primary colour (512x512); the storefront derives the 32/180/192 px icons from the published favicon.
- The emblem is the company's own GHR mark, redrawn as a vector from `docs/brand/logo-original.png` (300x70, the previous site's logo).
- Both are rendered from `docs/brand/mark.svg` by `node scripts/render-logo.mjs` (in `storefront/`).
