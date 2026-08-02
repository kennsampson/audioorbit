import * as THREE from 'three'

/**
 * Vertical alpha ramp used as the reflection's `alphaMap`.
 *
 * The reflection mesh is mirrored with a negative Y scale, which flips its UVs
 * along with the geometry. So the ramp is authored upside-down here — opaque at
 * the bottom of the texture — and lands opaque at the top, against the sleeve's
 * bottom edge, once mirrored.
 *
 * The curve is deliberately front-loaded: real reflections lose contrast fast,
 * and a linear fade reads as a second, ghostly album cover.
 */
export function makeFadeTexture(size = 128) {
  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = size
  const ctx = canvas.getContext('2d')

  const gradient = ctx.createLinearGradient(0, 0, 0, size)
  gradient.addColorStop(0, 'rgba(255,255,255,0)')
  gradient.addColorStop(0.45, 'rgba(255,255,255,0.06)')
  gradient.addColorStop(0.78, 'rgba(255,255,255,0.4)')
  gradient.addColorStop(1, 'rgba(255,255,255,1)')

  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 1, size)

  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping
  return texture
}
