import { useEffect, useMemo, useState } from 'react'
import { getCollection } from '../services/discogs'
import { TextureStore, LEVEL } from '../lib/textureStore'
import { sampleAlbums } from '../lib/collection'
import { GALLERY, PRELOAD_COUNT } from '../config'

/**
 * Owns the whole boot sequence: fetch the collection, warm enough textures to
 * fill a screen, then report ready.
 *
 * Returns the full collection rather than pre-built rows — the filter bar
 * decides what actually goes on the wall, and it can only do that if it has
 * everything to choose from.
 *
 * `progress` is a single 0–1 number covering both phases so the preloader can
 * show one honest bar instead of two disconnected ones.
 */
export function useCollection() {
  const [state, setState] = useState({
    status: 'loading',
    progress: 0,
    albums: [],
    error: null,
  })

  // Lazy initialiser: one store for the lifetime of the hook, constructed
  // during the first render rather than in an effect, since the scene needs
  // it to draw its very first frame.
  const [store] = useState(() => new TextureStore())

  useEffect(() => {
    let cancelled = false
    const set = (patch) =>
      !cancelled && setState((prev) => ({ ...prev, ...patch }))

    async function boot() {
      try {
        // Phase 1 (0 → 0.35): paginate the collection.
        const albums = await getCollection({
          onPage: (page, pages) =>
            set({ progress: 0.35 * (page / Math.max(pages, 1)) }),
        })

        if (!albums.length) {
          set({ status: 'empty', progress: 1 })
          return
        }

        const visible = sampleAlbums(albums, GALLERY.maxAlbums)

        // Phase 2 (0.35 → 1): warm a screenful of thumbnails.
        const warm = visible.slice(0, PRELOAD_COUNT)
        await store.preload(warm, (ratio) =>
          set({ progress: 0.35 + 0.65 * ratio }),
        )
        if (cancelled) return

        set({ status: 'ready', progress: 1, albums: visible })

        // Stream a buffer of thumbs behind the curtain so the first few
        // screens of scrolling are already warm. Beyond that the frame loop
        // requests textures as sleeves come into view — firing 500 requests
        // up front would just queue behind the ones actually being looked at.
        visible.slice(PRELOAD_COUNT, PRELOAD_COUNT + 96).forEach((album, i) => {
          store.request(album, LEVEL.THUMB, 200 + i)
        })
      } catch (error) {
        console.error('[audioorbit] collection load failed', error)
        set({ status: 'error', error })
      }
    }

    boot()
    return () => {
      cancelled = true
    }
  }, [store])

  useEffect(() => () => store.dispose(), [store])

  return useMemo(() => ({ ...state, store }), [state, store])
}
