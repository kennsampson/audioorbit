# AudioOrbit

An infinite, drag-scrollable wall of a Discogs record collection, rendered in
WebGL. Click a sleeve and it flies to the centre, tilts 25° on its X axis, and
the tracklist, year, label and total playtime slide in beside it.

## Running it

```bash
npm install && npm run dev
```

Copy `.env.example` to `.env` and fill in a Discogs username and
[personal access token](https://www.discogs.com/settings/developers).

## The one non-obvious constraint

`i.discogs.com` serves cover art **without an `Access-Control-Allow-Origin`
header**. A plain `<img>` renders fine, but uploading that image into a WebGL
texture throws:

```
SecurityError: Failed to execute 'texImage2D' ... contains cross-origin data
```

Every sleeve here is a textured plane, so all Discogs artwork has to be served
same-origin. That is what the `/discogs-img` proxy in
[vite.config.js](vite.config.js) does for `dev` and `preview`, and what
[public/\_redirects](public/_redirects) does on Netlify.

**Deploying anywhere else, you must reproduce that proxy**, or every cover will
fall back to a generated sleeve. Equivalents:

| Host    | Rule |
| ------- | ---- |
| Netlify | already in `public/_redirects` |
| Vercel  | `rewrites: [{ source: "/discogs-img/:path*", destination: "https://i.discogs.com/:path*" }]` |
| Nginx   | `location /discogs-img/ { proxy_pass https://i.discogs.com/; }` |

Set `VITE_IMAGE_PROXY` if you want a different path prefix.

## How cover art resolves

Three tiers, in order — the scene never blocks on any of them:

1. **Discogs** artwork through the proxy above.
2. **iTunes Search API** for releases Discogs has no scan for. Both that
   endpoint and the `mzstatic` CDN send `Access-Control-Allow-Origin: *`, so
   those load as textures directly, no proxy needed.
3. **A generated sleeve** drawn on a canvas — deterministic colours from the
   release id, artist initials, groove rings. Always available, never fails.

Textures also upgrade in place: generated → 150px thumb → 600px cover. Every
album is drawable on frame one and sharpens as bytes arrive, so the preloader
only has to wait on a screenful of thumbnails.

## Layout of the code

| Path | Role |
| ---- | ---- |
| [src/config.js](src/config.js) | Every tunable number — tile size, row speeds, tilt angle, hero framing |
| [src/services/discogs.js](src/services/discogs.js) | Collection pagination, normalisation, release detail |
| [src/services/covers.js](src/services/covers.js) | The three-tier art resolution above |
| [src/lib/textureStore.js](src/lib/textureStore.js) | Progressive texture pipeline, priority queue, VRAM ceiling |
| [src/components/Wall.jsx](src/components/Wall.jsx) | The scene: row wrapping, frame loop, detail transition |
| [src/components/DetailPanel.jsx](src/components/DetailPanel.jsx) | The text side of the detail view |
| [src/hooks/useWallInput.js](src/hooks/useWallInput.js) | Drag / wheel / arrow-key scrolling |

Two things in there are load-bearing and easy to undo by accident:

- `useWallInput` deliberately does **not** call `setPointerCapture`. Capturing
  retargets `pointerup` away from the canvas, and react-three-fiber then never
  synthesises the click that opens an album.
- `textureStore` frees superseded textures on a `setTimeout`, not a
  `requestAnimationFrame`. rAF is starved in a background tab, which would let
  every replaced texture pile up until the GPU drops the WebGL context.

## Knobs worth turning

In `src/config.js`:

- `GALLERY.maxAlbums` — 120 sleeves, sampled evenly across the whole collection
  rather than sliced off the front. Each is a draw call.
- `GALLERY.rowSpeed` / `rowPhase` — how far the three rows drift out of step.
- `DETAIL.tiltDeg` — currently `-25`. Positive tips the top of the sleeve
  toward the viewer instead of away.
- `MAX_FULL_RES_TEXTURES` — ceiling on resident 600px covers.
