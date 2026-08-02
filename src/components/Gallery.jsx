import { useCallback, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import Wall from './Wall'
import DetailPanel from './DetailPanel'
import FilterBar from './FilterBar'
import { useWallInput } from '../hooks/useWallInput'
import { filterAndSort, splitRows, FORMATS } from '../lib/collection'
import { CAMERA, GALLERY } from '../config'

export default function Gallery({ albums, store }) {
  const containerRef = useRef(null)
  const [selected, setSelected] = useState(null)
  const [filter, setFilter] = useState({ format: 'all', sort: 'added' })

  // How many releases sit in each format bucket. Computed off the unfiltered
  // collection so the numbers stay put as the user clicks between them.
  const counts = useMemo(() => {
    const tally = { all: albums.length }
    for (const { id } of FORMATS) {
      if (id !== 'all') tally[id] = 0
    }
    for (const album of albums) {
      if (album.kind in tally) tally[album.kind] += 1
    }
    return tally
  }, [albums])

  const visible = useMemo(
    () => filterAndSort(albums, filter),
    [albums, filter],
  )

  const rows = useMemo(
    () => splitRows(visible, GALLERY.rows),
    [visible],
  )

  // splitRows trims to the shortest row, so this is the count actually on the
  // wall — reporting `visible.length` would over-promise by up to two sleeves.
  const shown = rows.reduce((n, row) => n + row.length, 0)

  /** Mutable and shared with the render loop — never drives React state. */
  const scrollRef = useRef({
    current: 0,
    target: 0,
    velocity: 0,
    dragging: false,
    pointerDistance: 0,
  })

  useWallInput(containerRef, scrollRef, !selected)

  const handleSelect = useCallback((album) => {
    // Ignore the click that ends a drag.
    if (scrollRef.current.pointerDistance > GALLERY.dragThreshold) return
    setSelected((prev) => (prev === album ? null : album))
  }, [])

  const handleClose = useCallback(() => setSelected(null), [])

  const handleFilterChange = useCallback((next) => {
    // Drop the selection first: the open sleeve may not survive the new
    // filter, and Wall can only animate a sleeve home while it still exists.
    setSelected(null)
    setFilter(next)
    // A fresh set means fresh geometry — start it from the left edge rather
    // than wherever the previous, longer wall happened to be scrolled to.
    scrollRef.current.current = 0
    scrollRef.current.target = 0
  }, [])

  return (
    <div className="gallery" ref={containerRef}>
      <Canvas
        flat
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov: CAMERA.fov, position: [0, 0, CAMERA.z], near: 0.1, far: 100 }}
      >
        <Wall
          rows={rows}
          store={store}
          scrollRef={scrollRef}
          selected={selected}
          onSelect={handleSelect}
        />
      </Canvas>

      <header className="chrome chrome--top">
        <div className="chrome__row">
          <span className="chrome__mark">AUDIO&thinsp;ORBIT</span>
          <span className="chrome__meta">
            {shown === albums.length
              ? `${albums.length} releases`
              : `${shown} of ${albums.length} releases`}
          </span>
        </div>
        <FilterBar
          filter={filter}
          onChange={handleFilterChange}
          counts={counts}
        />
      </header>

      <footer className="chrome chrome--bottom">
        <span className="chrome__hint">Drag or scroll to explore</span>
      </footer>

      <DetailPanel album={selected} onClose={handleClose} />
    </div>
  )
}
