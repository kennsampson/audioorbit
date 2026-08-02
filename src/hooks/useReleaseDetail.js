import { useEffect, useState } from 'react'
import { getReleaseDetail } from '../services/discogs'

/** Tracklists are not in the collection payload, so they're fetched per click. */
const cache = new Map()

function readCache(id) {
  if (!id) return { detail: null, status: 'idle' }
  if (cache.has(id)) return { detail: cache.get(id), status: 'ready' }
  return { detail: null, status: 'loading' }
}

export function useReleaseDetail(album) {
  const id = album?.id
  const [state, setState] = useState(() => ({ id, ...readCache(id) }))

  // Reset during render when the album changes. Doing this in an effect would
  // paint one frame of the previous album's tracklist first.
  if (state.id !== id) {
    setState({ id, ...readCache(id) })
  }

  useEffect(() => {
    if (!id || cache.has(id)) return

    let cancelled = false

    getReleaseDetail(id)
      .then((detail) => {
        cache.set(id, detail)
        if (!cancelled) setState({ id, detail, status: 'ready' })
      })
      .catch((error) => {
        console.error('[audioorbit] release detail failed', error)
        if (!cancelled) setState({ id, detail: null, status: 'error' })
      })

    return () => {
      cancelled = true
    }
  }, [id])

  return state
}
