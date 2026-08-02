import { useEffect } from 'react'
import { GALLERY } from '../config'

const clamp = (value, min, max) => Math.min(Math.max(value, min), max)

/** One sleeve per arrow-key press. */
const KEY_STEP = GALLERY.tile + GALLERY.gapX

/**
 * Drag, wheel and keyboard scrolling for the wall.
 *
 * Written against Pointer Events directly rather than a gesture library so it
 * shares one mutable scroll object with the render loop and can't fight
 * react-three-fiber's own pointer handling for clicks.
 *
 * `pointerDistance` is reset on pointerdown and accumulated on pointermove but
 * never cleared on pointerup — so a click handler firing afterwards can tell a
 * tap from the end of a drag, regardless of listener order.
 */
export function useWallInput(targetRef, scrollRef, enabled) {
  useEffect(() => {
    const el = targetRef.current
    if (!el) return

    let pointerId = null
    let lastX = 0
    let originX = 0
    let originY = 0
    let lastTime = 0

    const onPointerDown = (event) => {
      if (!enabled || event.button !== 0) return
      pointerId = event.pointerId
      // Deliberately NOT setPointerCapture: capturing here would retarget
      // pointerup away from the canvas, and react-three-fiber would never
      // synthesise the click that opens an album. Tracking on window instead
      // keeps the drag alive outside the element without stealing events.

      lastX = event.clientX
      originX = event.clientX
      originY = event.clientY
      lastTime = event.timeStamp

      const scroll = scrollRef.current
      scroll.dragging = true
      scroll.pointerDistance = 0
      document.body.classList.add('is-dragging')
    }

    const onPointerMove = (event) => {
      if (event.pointerId !== pointerId) return
      const scroll = scrollRef.current

      const dx = event.clientX - lastX
      lastX = event.clientX

      const dt = Math.max(event.timeStamp - lastTime, 1)
      lastTime = event.timeStamp

      const move = dx * GALLERY.dragSpeed
      scroll.target += move
      scroll.velocity = move / (dt / 1000)
      scroll.pointerDistance = Math.hypot(
        event.clientX - originX,
        event.clientY - originY,
      )
    }

    const endDrag = (event) => {
      if (event.pointerId !== pointerId) return
      const scroll = scrollRef.current

      // Fling: hand the release velocity to the target and let the damping
      // in the frame loop do the deceleration.
      scroll.target += clamp(scroll.velocity * 0.16, -8, 8)
      scroll.velocity = 0
      scroll.dragging = false

      pointerId = null
      document.body.classList.remove('is-dragging')
    }

    const onWheel = (event) => {
      if (!enabled) return
      event.preventDefault()
      // Trackpads send horizontal intent on deltaX; wheels send deltaY.
      const delta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY
      scrollRef.current.target -= delta * GALLERY.wheelSpeed
    }

    const onKeyDown = (event) => {
      if (!enabled) return
      if (event.key === 'ArrowRight') scrollRef.current.target -= KEY_STEP
      else if (event.key === 'ArrowLeft') scrollRef.current.target += KEY_STEP
    }

    el.addEventListener('pointerdown', onPointerDown)
    el.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', endDrag)
    window.addEventListener('pointercancel', endDrag)
    window.addEventListener('keydown', onKeyDown)

    return () => {
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('wheel', onWheel)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', endDrag)
      window.removeEventListener('pointercancel', endDrag)
      window.removeEventListener('keydown', onKeyDown)
      document.body.classList.remove('is-dragging')
    }
  }, [targetRef, scrollRef, enabled])
}
