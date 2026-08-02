import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Discogs serves cover art from i.discogs.com WITHOUT an
 * `Access-Control-Allow-Origin` header. A plain <img> renders fine, but
 * uploading that image into a WebGL texture throws:
 *
 *   SecurityError: Failed to execute 'texImage2D' ... contains cross-origin data
 *
 * The whole gallery is textured planes, so every cover has to be served
 * same-origin. These proxies do that in `vite dev` and `vite preview`.
 * For production see public/_redirects (Netlify) or the notes in README.md.
 */
const imageProxy = {
  '/discogs-img': {
    target: 'https://i.discogs.com',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/discogs-img/, ''),
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy: imageProxy },
  preview: { proxy: imageProxy },
})
