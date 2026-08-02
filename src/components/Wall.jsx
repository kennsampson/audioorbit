import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import gsap from 'gsap'
import AlbumCover from './AlbumCover'
import { DETAIL, GALLERY } from '../config'
import { LEVEL } from '../lib/textureStore'
import { makeShadowTexture } from '../lib/shadowTexture'
import { makeFadeTexture } from '../lib/fadeTexture'

const PITCH_X = GALLERY.tile + GALLERY.gapX
const PITCH_Y = GALLERY.tile + GALLERY.gapY
const TILT = THREE.MathUtils.degToRad(DETAIL.tiltDeg)

/** Wrap a coordinate into [-width/2, width/2) — the whole infinite-loop trick. */
function wrap(value, width) {
  return (((value + width / 2) % width) + width) % width - width / 2
}

/** Snapshot of where a sleeve sat on the wall, so it can be put back exactly. */
function captureHome(mesh) {
  return {
    x: mesh.position.x,
    y: mesh.position.y,
    z: mesh.position.z,
    ry: mesh.rotation.y,
    scale: mesh.scale.x,
  }
}

/** Hand a sleeve back to the frame loop, wherever its animation got to. */
function releaseItem(item) {
  const { mesh, home } = item
  if (home) {
    mesh.position.set(home.x, home.y, home.z)
    mesh.rotation.y = home.ry
    mesh.scale.set(home.scale, home.scale, 1)
  }
  mesh.renderOrder = 0
  mesh.material.depthTest = true
  item.detached = false
  item.home = null
}

export default function Wall({ rows, store, scrollRef, selected, onSelect }) {
  const { camera, viewport, gl } = useThree()
  const registry = useMemo(() => new Map(), [])
  const dimRef = useRef()
  const shadowRef = useRef()
  const reflectionRef = useRef()
  const activeRef = useRef(null)
  const timelineRef = useRef(null)

  const shadowTexture = useMemo(() => makeShadowTexture(), [])
  const fadeTexture = useMemo(() => makeFadeTexture(), [])

  // The reflection needs the same texture the hero is wearing, including the
  // full-resolution upgrade that lands after the sleeve has already flown out.
  // The current texture is a cache read, so it happens during render; only the
  // later upgrade is an actual subscription. Tagging the upgrade with its album
  // id keeps a slow-arriving texture from painting onto the next selection.
  const [upgrade, setUpgrade] = useState(null)
  useEffect(() => {
    if (!selected) return undefined
    const { id } = selected
    return store.subscribe(id, (texture) => setUpgrade({ id, texture }))
  }, [selected, store])

  const heroTexture = selected
    ? (upgrade?.id === selected.id ? upgrade.texture : null) ??
      store.peek(selected).texture
    : null

  useLayoutEffect(() => store.setRenderer(gl), [store, gl])

  const rowWidths = useMemo(
    () => rows.map((row) => Math.max(row.length, 1) * PITCH_X),
    [rows],
  )

  /**
   * Where the hero sleeve lands. Derived from the true frustum size at
   * DETAIL.heroZ so it fills the same share of the screen on any display.
   */
  const heroPose = useMemo(() => {
    const frustum = viewport.getCurrentViewport(camera, [0, 0, DETAIL.heroZ])
    const stacked = window.innerWidth < DETAIL.stackBreakpoint

    const heightRatio = stacked ? 0.44 : DETAIL.heroHeightRatio
    const height = frustum.height * heightRatio

    return {
      x: stacked
        ? 0
        : -frustum.width / 2 + frustum.width * DETAIL.heroCenterX,
      y: frustum.height * (stacked ? 0.22 : DETAIL.heroLift),
      z: DETAIL.heroZ,
      scale: height / GALLERY.tile,
    }
  }, [camera, viewport])

  const dimSize = useMemo(() => {
    const frustum = viewport.getCurrentViewport(camera, [0, 0, DETAIL.dimZ])
    return [frustum.width * 1.2, frustum.height * 1.2]
  }, [camera, viewport])

  // ── the detail transition ────────────────────────────────────────────────
  useEffect(() => {
    timelineRef.current?.kill()

    const dim = dimRef.current
    const shadow = shadowRef.current
    const reflection = reflectionRef.current
    if (!dim || !shadow || !reflection) return

    const ease = 'power3.inOut'
    const { duration } = DETAIL
    const active = activeRef.current

    // A sleeve can still be flying home when a *different* one is clicked —
    // the kill() above froze it mid-air, so put it back before moving on.
    // The `selected &&` is load-bearing: on close `selected` is null, and
    // without it this snap-releases the very sleeve we are about to animate
    // home, clearing the `home` pose the close tween needs.
    if (active && selected && active.album !== selected) {
      releaseItem(active)
      activeRef.current = null
    }

    if (selected) {
      const item = registry.get(selected)
      if (!item?.mesh) return
      const { mesh } = item

      // Only snapshot on the way out of the wall. Re-running this effect
      // (a resize, or re-selecting mid-close) must not record the hero pose
      // as the place to return to.
      if (!item.detached) {
        item.home = captureHome(mesh)
        item.detached = true
        item.hovered = false
        mesh.renderOrder = 20
        mesh.material.depthTest = false
      }
      activeRef.current = item

      // Pull the full-resolution scan; this one is going to fill the screen.
      store.request(selected, LEVEL.COVER, 0)

      timelineRef.current = gsap
        .timeline()
        // Named axes, not a spread of heroPose — spreading would hand GSAP the
        // pose's `scale` key as a property of a Vector3, which it can't tween.
        .to(
          mesh.position,
          { x: heroPose.x, y: heroPose.y, z: heroPose.z, duration, ease },
          0,
        )
        .to(mesh.rotation, { y: TILT, duration, ease }, 0)
        .to(
          mesh.scale,
          { x: heroPose.scale, y: heroPose.scale, duration, ease },
          0,
        )
        .to(dim.material, { opacity: 0.93, duration: duration * 0.7 }, 0)
        .to(shadow.material, { opacity: 0.45, duration: duration * 0.8 }, 0.15)
        // Trails the sleeve — a reflection that arrives with it draws the eye
        // downward exactly when the artwork should be landing.
        .to(
          reflection.material,
          { opacity: DETAIL.reflectionOpacity, duration: duration * 0.6 },
          duration * 0.45,
        )
    } else if (active) {
      const { mesh, home } = active

      // Belt and braces: an unbalanced release would otherwise throw inside
      // the Canvas subtree, and React tears the whole renderer down with it.
      if (!home) {
        releaseItem(active)
        activeRef.current = null
        dim.material.opacity = 0
        shadow.material.opacity = 0
        reflection.material.opacity = 0
        return
      }

      timelineRef.current = gsap
        .timeline({
          onComplete: () => {
            releaseItem(active)
            if (activeRef.current === active) activeRef.current = null
          },
        })
        .to(
          mesh.position,
          { x: home.x, y: home.y, z: home.z, duration, ease },
          0,
        )
        .to(mesh.rotation, { y: home.ry, duration, ease }, 0)
        .to(mesh.scale, { x: home.scale, y: home.scale, duration, ease }, 0)
        .to(dim.material, { opacity: 0, duration: duration * 0.8 }, 0)
        .to(shadow.material, { opacity: 0, duration: duration * 0.4 }, 0)
        .to(reflection.material, { opacity: 0, duration: duration * 0.3 }, 0)
    }
  }, [selected, registry, heroPose, store])

  // ── the frame loop ───────────────────────────────────────────────────────
  useFrame((_, rawDelta) => {
    // Clamp: a backgrounded tab resumes with a huge delta and would teleport.
    const delta = Math.min(rawDelta, 1 / 20)
    const scroll = scrollRef.current
    const frozen = Boolean(selected)

    if (!frozen && !scroll.dragging) {
      scroll.target -= GALLERY.drift * delta
    }

    // Frame-rate independent exponential approach.
    const k = 1 - Math.exp(-GALLERY.damping * delta)
    scroll.current += (scroll.target - scroll.current) * k

    // Mirror the hero sleeve wherever its tween has got to this frame, rather
    // than tweening a second copy in parallel — one source of truth, so the
    // reflection can never drift out of register with the artwork above it.
    const reflection = reflectionRef.current
    const hero = activeRef.current?.mesh
    if (reflection && hero) {
      const half = (GALLERY.tile / 2) * hero.scale.y
      reflection.position.set(
        hero.position.x,
        hero.position.y - half * 2 - DETAIL.reflectionGap,
        hero.position.z,
      )
      reflection.rotation.y = hero.rotation.y
      reflection.scale.set(hero.scale.x, -hero.scale.y, 1)
    }

    const halfW = viewport.width / 2
    const cullEdge = halfW + GALLERY.tile

    for (const item of registry.values()) {
      const { mesh } = item
      if (!mesh) continue

      // Hover easing runs even while detached so it settles cleanly.
      const hoverTarget = item.hovered && !frozen ? 1 : 0
      item.hover += (hoverTarget - item.hover) * k

      if (item.detached) continue

      const width = rowWidths[item.row]
      const x = wrap(
        (item.index + GALLERY.rowPhase[item.row]) * PITCH_X +
          scroll.current * GALLERY.rowSpeed[item.row],
        width,
      )

      mesh.position.x = x
      mesh.position.y =
        (item.row - (rows.length - 1) / 2) * PITCH_Y + item.hover * 0.12
      mesh.position.z = item.hover * 0.35

      const scale = 1 + item.hover * (GALLERY.hoverScale - 1)
      mesh.scale.set(scale, scale, 1)

      const onScreen = Math.abs(x) < cullEdge
      mesh.visible = onScreen

      // Anything on screen earns the good texture; the queue sorts the rest out.
      if (onScreen) store.request(item.album, LEVEL.COVER, 10)
    }
  })

  return (
    <group>
      {rows.map((row, rowIndex) =>
        row.map((album, index) => (
          <AlbumCover
            key={`${album.instanceId}-${index}`}
            album={album}
            store={store}
            registry={registry}
            row={rowIndex}
            index={index}
            onSelect={onSelect}
          />
        )),
      )}

      {/* Dim sheet: sits between the wall and the hero sleeve. */}
      <mesh ref={dimRef} position={[0, 0, DETAIL.dimZ]} renderOrder={10}>
        <planeGeometry args={dimSize} />
        <meshBasicMaterial
          color="#0b0a0c"
          transparent
          opacity={0}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Mirrored sleeve. Negative Y scale is applied in the frame loop, which
          reverses the winding order — hence DoubleSide, or it renders blank. */}
      <mesh ref={reflectionRef} renderOrder={16}>
        <planeGeometry args={[GALLERY.tile, GALLERY.tile]} />
        <meshBasicMaterial
          map={heroTexture}
          alphaMap={fadeTexture}
          side={THREE.DoubleSide}
          transparent
          opacity={0}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>

      {/* Soft pool anchoring the sleeve to its reflection. A flat billboard:
          with the sleeve now turning about Y, an X-tilted shadow would read as
          lying on a floor that nothing else in the scene implies. */}
      <mesh
        ref={shadowRef}
        position={[
          heroPose.x,
          heroPose.y - heroPose.scale * GALLERY.tile * 0.5,
          DETAIL.heroZ - 0.4,
        ]}
        scale={[heroPose.scale * 1.15, heroPose.scale * 0.5, 1]}
        renderOrder={15}
      >
        <planeGeometry args={[GALLERY.tile, GALLERY.tile]} />
        <meshBasicMaterial
          map={shadowTexture}
          transparent
          opacity={0}
          depthWrite={false}
          depthTest={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  )
}
