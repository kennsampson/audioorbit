import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { GALLERY } from '../config'

/**
 * One sleeve on the wall.
 *
 * The mesh transform is driven imperatively from Wall's single `useFrame`, so
 * this component only re-renders when its texture upgrades — never per frame.
 */
export default function AlbumCover({ album, store, registry, row, index, onSelect }) {
  const meshRef = useRef()
  const [texture, setTexture] = useState(() => store.peek(album).texture)

  useEffect(() => store.subscribe(album.id, setTexture), [album.id, store])

  useLayoutEffect(() => {
    const record = {
      album,
      mesh: meshRef.current,
      row,
      index,
      hovered: false,
      hover: 0,
      detached: false,
      home: null,
    }
    registry.set(album, record)
    return () => registry.delete(album)
  }, [album, registry, row, index])

  const setHovered = (value) => {
    const record = registry.get(album)
    if (record) record.hovered = value
    document.body.classList.toggle('is-pointing', value)
  }

  return (
    <mesh
      ref={meshRef}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHovered(true)
      }}
      onPointerOut={() => setHovered(false)}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(album, e)
      }}
    >
      <planeGeometry args={[GALLERY.tile, GALLERY.tile]} />
      <meshBasicMaterial map={texture} toneMapped={false} transparent />
    </mesh>
  )
}
