import * as THREE from 'three'
import { MAX_CONCURRENT_IMAGES, MAX_FULL_RES_TEXTURES } from '../config'
import { generatePlaceholderCover, lookupItunesArtwork } from '../services/covers'

/**
 * Progressive texture pipeline.
 *
 * Every album is renderable on frame one — it starts on a generated sleeve —
 * and then upgrades in place: generated → 150px thumb → 600px cover. Nothing
 * in the scene ever waits on a network request, and the wall fills in
 * sharpening rather than popping in.
 *
 * Textures are mutated on the material directly by subscribers, so an upgrade
 * costs one GPU upload and zero React reconciliation of the scene graph.
 */

export const LEVEL = {
  PLACEHOLDER: 0,
  THUMB: 1,
  COVER: 2,
}

export class TextureStore {
  constructor() {
    /** id → { texture, level, pending } */
    this.entries = new Map()
    /** id → album, so an eviction can re-request art without the caller. */
    this.albums = new Map()
    /** id → Set<callback> */
    this.listeners = new Map()
    this.queue = []
    this.active = 0
    this.maxAnisotropy = 1
    /** Insertion-ordered ids currently holding a full-resolution texture.
     *  A Set preserves order, so the oldest entry is simply the first. */
    this.fullRes = new Set()
    /** Bumped by dispose(). In-flight loads compare against it and bail, which
     *  also lets the store survive StrictMode's mount → unmount → mount. */
    this.generation = 0
  }

  /** Called once the WebGL context exists so covers stay sharp at an angle. */
  setRenderer(renderer) {
    this.maxAnisotropy = renderer.capabilities.getMaxAnisotropy()
  }

  /** Synchronous — always returns something drawable. */
  peek(album) {
    let entry = this.entries.get(album.id)
    if (!entry) {
      this.albums.set(album.id, album)
      const texture = new THREE.CanvasTexture(generatePlaceholderCover(album))
      this.#configure(texture)
      entry = { texture, level: LEVEL.PLACEHOLDER, pending: -1 }
      this.entries.set(album.id, entry)
    }
    return entry
  }

  /**
   * Ask for `album` at `level`. Lower `priority` runs first, which is how
   * on-screen covers jump the queue ahead of the rest of the collection.
   */
  request(album, level, priority = 100) {
    const entry = this.peek(album)
    if (entry.level >= level || entry.pending >= level) return

    entry.pending = level
    this.queue.push({ album, level, priority })
    this.#pump()
  }

  subscribe(id, callback) {
    if (!this.listeners.has(id)) this.listeners.set(id, new Set())
    this.listeners.get(id).add(callback)
    return () => this.listeners.get(id)?.delete(callback)
  }

  /** Resolves when `albums` are all at least at THUMB (or have given up). */
  preload(albums, onProgress) {
    let done = 0
    const total = albums.length || 1
    return Promise.all(
      albums.map((album, i) =>
        this.#load(album, LEVEL.THUMB, i).finally(() => {
          done += 1
          onProgress?.(done / total)
        }),
      ),
    )
  }

  dispose() {
    this.generation += 1
    this.queue.length = 0
    this.active = 0
    for (const entry of this.entries.values()) entry.texture.dispose()
    this.entries.clear()
    this.albums.clear()
    this.fullRes.clear()
    this.listeners.clear()
  }

  // ── internals ───────────────────────────────────────────────────────────

  #pump() {
    while (this.active < MAX_CONCURRENT_IMAGES && this.queue.length) {
      // Small queues; a scan beats maintaining a heap.
      let best = 0
      for (let i = 1; i < this.queue.length; i += 1) {
        if (this.queue[i].priority < this.queue[best].priority) best = i
      }
      const job = this.queue.splice(best, 1)[0]
      this.active += 1
      this.#load(job.album, job.level, job.priority).finally(() => {
        this.active -= 1
        this.#pump()
      })
    }
  }

  async #load(album, level, priority) {
    const generation = this.generation
    const entry = this.peek(album)
    if (entry.level >= level) return

    let url = level === LEVEL.COVER ? album.coverUrl : album.thumbUrl

    // Nothing from Discogs — try the outside world before giving up.
    if (!url && !album.itunesTried) {
      album.itunesTried = true
      album.itunesUrl = await lookupItunesArtwork(album)
    }
    url = url || album.itunesUrl
    if (!url || generation !== this.generation) return

    try {
      const image = await loadImage(url)
      if (generation !== this.generation) return

      const texture = new THREE.Texture(image)
      this.#configure(texture)
      texture.needsUpdate = true

      const previous = entry.texture
      entry.texture = texture
      entry.level = level
      entry.pending = -1

      this.#emit(album.id, entry)
      // Free the old texture once React has swapped the material's map.
      // Deliberately a timer, not requestAnimationFrame: rAF is starved in a
      // backgrounded or hidden tab, which would let every superseded texture
      // pile up on the GPU until the context is lost.
      setTimeout(() => previous?.dispose(), 0)

      this.#trackFullRes(album.id, level)

      // A cover that is already on screen deserves the full-resolution art.
      if (level === LEVEL.THUMB && album.coverUrl && priority < 40) {
        this.request(album, LEVEL.COVER, priority)
      }
    } catch {
      // Keep whatever we already have; a missing scan is not an error state.
      entry.pending = -1
    }
  }

  /**
   * Bound how many 600px covers are resident at once.
   *
   * A full-resolution sleeve is ~1.4MB on the GPU before mipmaps; letting every
   * album the user scrolls past keep one is how you lose the WebGL context on a
   * modest GPU. Evicted albums drop back to their thumbnail and will re-upgrade
   * for free from the HTTP cache if they scroll back into view.
   */
  #trackFullRes(id, level) {
    if (level !== LEVEL.COVER) return

    this.fullRes.delete(id)
    this.fullRes.add(id)
    if (this.fullRes.size <= MAX_FULL_RES_TEXTURES) return

    const oldest = this.fullRes.values().next().value
    this.fullRes.delete(oldest)

    const entry = this.entries.get(oldest)
    if (!entry || entry.level !== LEVEL.COVER) return

    const album = this.albums.get(oldest)
    if (!album?.thumbUrl) return

    // Demote so a later request() will happily fetch the cover again.
    entry.level = LEVEL.PLACEHOLDER
    entry.pending = -1
    this.request(album, LEVEL.THUMB, 300)
  }

  #configure(texture) {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = this.maxAnisotropy
    texture.minFilter = THREE.LinearMipmapLinearFilter
    texture.magFilter = THREE.LinearFilter
    texture.generateMipmaps = true
  }

  /** Subscribers get the texture itself — the entry object is mutated in
   *  place, so passing it would never look like a change to React. */
  #emit(id, entry) {
    const subs = this.listeners.get(id)
    if (!subs) return
    for (const callback of subs) callback(entry.texture)
  }
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image()
    // Required for the iTunes CDN; harmless for our same-origin proxy path.
    image.crossOrigin = 'anonymous'
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error(`Failed to load ${url}`))
    image.src = url
  })
}
