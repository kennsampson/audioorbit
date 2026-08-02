/**
 * Every tunable number for the gallery lives here so the scene can be
 * re-proportioned without hunting through component code.
 * World units; the camera is set up so ~9.2 units fill the viewport height.
 */

export const CAMERA = {
  fov: 42,
  z: 12,
}

export const GALLERY = {
  /** Ceiling on covers placed on the wall. Off-screen sleeves are culled to
   *  `visible = false` every frame, so the draw-call cost tracks what fits on
   *  screen (~24) rather than this number; the real cost is one small thumb
   *  texture each. Set high enough to show a full collection uncut. */
  maxAlbums: 600,
  rows: 3,

  /** Cover plane size and the space between them.
   *  Three rows at this pitch span ~7.9 units against a ~9.2-unit viewport
   *  height, so the outer rows keep a margin instead of being cropped. */
  tile: 2.3,
  gapX: 0.55,
  gapY: 0.5,

  /** Per-row scroll multipliers. Same direction, different rates, so the rows
   *  drift out of phase and the wall never looks like a rigid grid. */
  rowSpeed: [1, 0.68, 1.28],

  /** Starting phase per row, in tiles. Without this the three rows begin
   *  perfectly column-aligned, which reads as a spreadsheet. */
  rowPhase: [0, 0.5, 0.22],

  /** Idle horizontal drift in world-units/second when nobody is interacting. */
  drift: 0.42,

  /** Exponential damping toward the target scroll. Higher = snappier. */
  damping: 5.5,

  /** Input → world-unit conversion. */
  dragSpeed: 0.018,
  wheelSpeed: 0.007,

  /** Pointer travel (px) past which a pointerup counts as a drag, not a click. */
  dragThreshold: 6,

  /** Hover lift. */
  hoverScale: 1.06,
}

export const DETAIL = {
  /** 25°, swung about the Y axis — the sleeve turns like a door, its left
   *  edge coming toward the viewer. (An X-axis tilt pitches it top-away,
   *  which foreshortens the artwork into a wedge.) */
  tiltDeg: 25,

  /** Depth planes: the dim sheet sits between the wall and the hero cover. */
  dimZ: 4,
  heroZ: 6,

  /** Hero cover height as a fraction of the viewport height at heroZ.
   *  The reflection needs roughly the same again beneath it, so this stays
   *  well under half. */
  heroHeightRatio: 0.46,

  /** Lift, as a fraction of viewport height, to leave room for the
   *  reflection below and keep the pair optically centred. */
  heroLift: 0.13,

  /** Mirrored sleeve under the hero. */
  reflectionOpacity: 0.3,
  /** World-unit gap between the sleeve's bottom edge and its reflection. */
  reflectionGap: 0.04,

  /** Horizontal centre of the hero cover, as a fraction of viewport width
   *  measured from the left edge. The info panel owns the right side. */
  heroCenterX: 0.26,

  /** Below this viewport width the layout stacks: cover up top, panel below. */
  stackBreakpoint: 900,

  duration: 0.9,
}

/** Number of thumbnails to have in hand before the preloader gets out of the way. */
export const PRELOAD_COUNT = 24

/** Concurrent image requests. Browsers cap ~6 per origin anyway. */
export const MAX_CONCURRENT_IMAGES = 6

/** Ceiling on resident 600px covers (~1.4MB of VRAM each before mipmaps).
 *  Past this the least-recently-upgraded album falls back to its thumbnail,
 *  which keeps the WebGL context alive on modest GPUs. */
export const MAX_FULL_RES_TEXTURES = 36
