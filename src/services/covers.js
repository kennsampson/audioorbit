/**
 * Cover art resolution.
 *
 * Three tiers, in order:
 *   1. Discogs artwork, rewritten to a same-origin path (see vite.config.js —
 *      i.discogs.com sends no CORS header, so raw URLs cannot become textures).
 *   2. iTunes Search API for releases Discogs has no image for. Both the search
 *      endpoint and the mzstatic CDN send `Access-Control-Allow-Origin: *`, so
 *      those load as textures directly with no proxy.
 *   3. A generated sleeve drawn on a canvas — always available, never fails.
 */

const IMAGE_PROXY = import.meta.env.VITE_IMAGE_PROXY ?? '/discogs-img'
const DISCOGS_IMAGE_HOST = 'i.discogs.com'

/** Discogs uses an empty string or a spacer GIF when a release has no scan. */
export function isMissingArtwork(url) {
  return !url || url.includes('spacer.gif')
}

/** https://i.discogs.com/abc/def.jpeg → /discogs-img/abc/def.jpeg */
export function proxyImage(url) {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.hostname !== DISCOGS_IMAGE_HOST) return url
    return `${IMAGE_PROXY}${parsed.pathname}${parsed.search}`
  } catch {
    return url
  }
}

// ── iTunes fallback ───────────────────────────────────────────────────────

const itunesCache = new Map()

/**
 * Best-effort artwork lookup for a release Discogs has no image for.
 * Matching is fuzzy (iTunes has no Discogs release IDs), so this is only ever
 * used when there is nothing better to show. Resolves to null on any failure.
 */
export async function lookupItunesArtwork({ artist, title }, signal) {
  const key = `${artist}::${title}`.toLowerCase()
  if (itunesCache.has(key)) return itunesCache.get(key)

  const promise = (async () => {
    try {
      const term = encodeURIComponent(`${artist} ${title}`.slice(0, 180))
      const res = await fetch(
        `https://itunes.apple.com/search?term=${term}&entity=album&limit=1`,
        { signal },
      )
      if (!res.ok) return null
      const data = await res.json()
      const art = data?.results?.[0]?.artworkUrl100
      // The CDN will serve any size; ask for something texture-worthy.
      return art ? art.replace('100x100bb', '600x600bb') : null
    } catch {
      return null
    }
  })()

  itunesCache.set(key, promise)
  return promise
}

// ── generated sleeve ──────────────────────────────────────────────────────

const SIZE = 512
const placeholderCache = new Map()

/**
 * Deterministic sleeve for a release: the same album always gets the same
 * colours, so it reads as that record's artwork rather than as an error state.
 */
export function generatePlaceholderCover({ id, artist, title }) {
  const cacheKey = id ?? `${artist}-${title}`
  if (placeholderCache.has(cacheKey)) return placeholderCache.get(cacheKey)

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE
  const ctx = canvas.getContext('2d')

  const hue = hashString(String(cacheKey)) % 360
  const hue2 = (hue + 40) % 360

  const bg = ctx.createLinearGradient(0, 0, SIZE, SIZE)
  bg.addColorStop(0, `hsl(${hue} 32% 26%)`)
  bg.addColorStop(1, `hsl(${hue2} 38% 12%)`)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, SIZE, SIZE)

  // Concentric grooves, offset like a record poking out of the sleeve.
  ctx.save()
  ctx.globalAlpha = 0.11
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 1
  for (let r = 60; r < SIZE * 0.78; r += 11) {
    ctx.beginPath()
    ctx.arc(SIZE * 0.72, SIZE * 0.32, r, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()

  const initials = getInitials(artist)
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.font = `600 ${SIZE * 0.26}px Outfit, system-ui, sans-serif`
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(initials, SIZE * 0.09, SIZE * 0.74)

  ctx.fillStyle = 'rgba(255,255,255,0.5)'
  ctx.font = `400 ${SIZE * 0.045}px Outfit, system-ui, sans-serif`
  ctx.fillText(truncate(title ?? '', 28).toUpperCase(), SIZE * 0.09, SIZE * 0.84)

  ctx.strokeStyle = 'rgba(255,255,255,0.14)'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, SIZE - 2, SIZE - 2)

  placeholderCache.set(cacheKey, canvas)
  return canvas
}

function getInitials(artist = '') {
  const words = artist.replace(/^(the|a)\s+/i, '').split(/\s+/).filter(Boolean)
  if (!words.length) return '??'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[1][0]).toUpperCase()
}

function truncate(value, max) {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value
}

/** FNV-1a — small, stable, and good enough to pick a hue. */
function hashString(value) {
  let h = 0x811c9dc5
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return Math.abs(h)
}
