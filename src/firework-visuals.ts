import type { FireworkPattern } from './fireworks'

export type FireworkDirectionSample = {
  direction: [number, number, number]
  speedScale: number
}

/** 心形曲线的密集折线，带累计长度。 */
const HEART_OUTLINE = (() => {
  const points: { x: number; y: number; length: number }[] = []
  for (let i = 0; i <= 360; i++) {
    const a = (i / 360) * Math.PI * 2
    const x = (16 * Math.sin(a) ** 3) / 17
    const y = (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17
    const last = points[points.length - 1]
    points.push({ x, y, length: last ? last.length + Math.hypot(x - last.x, y - last.y) : 0 })
  }
  return points
})()

/** 图案弹在正对镜头平面上的轮廓点，范围约 -1 到 1。 */
function getShapePoint(pattern: 'heart' | 'star' | 'smiley', index: number, count: number): [number, number] {
  const t = (index % count) / count
  if (pattern === 'heart') {
    // 按弧长取点，避免星体挤在上下两个尖角。
    const target = t * HEART_OUTLINE[HEART_OUTLINE.length - 1].length
    const end = HEART_OUTLINE.findIndex(point => point.length > target)
    const from = HEART_OUTLINE[end - 1]
    const to = HEART_OUTLINE[end]
    const along = (target - from.length) / (to.length - from.length)
    return [from.x + (to.x - from.x) * along, from.y + (to.y - from.y) * along]
  }
  if (pattern === 'star') {
    const edge = Math.floor(t * 10)
    const along = t * 10 - edge
    const vertex = (i: number): [number, number] => {
      const angle = Math.PI / 2 + (i * Math.PI) / 5
      const radius = i % 2 === 0 ? 1 : 0.42
      return [Math.cos(angle) * radius, Math.sin(angle) * radius]
    }
    const [ax, ay] = vertex(edge)
    const [bx, by] = vertex(edge + 1)
    return [ax + (bx - ax) * along, ay + (by - ay) * along]
  }
  // 笑脸：55% 脸廓，两只眼睛各 10%，其余是嘴。
  if (t < 0.55) {
    const a = (t / 0.55) * Math.PI * 2
    return [Math.cos(a), Math.sin(a)]
  }
  if (t < 0.75) {
    const side = t < 0.65 ? -1 : 1
    const a = ((t - 0.55) / 0.1) * Math.PI * 2
    return [side * 0.36 + Math.cos(a) * 0.09, 0.32 + Math.sin(a) * 0.09]
  }
  const a = Math.PI * (7 / 6 + ((t - 0.75) / 0.25) * (2 / 3))
  return [Math.cos(a) * 0.6, Math.sin(a) * 0.6]
}

/**
 * Creates a normalized launch direction from a pair of uniform random samples.
 * Keeping this geometry independent from Three.js makes visual rules testable.
 */
export function getFireworkDirection(
  pattern: FireworkPattern,
  index: number,
  count: number,
  u: number,
  v: number,
  depth = 0,
): FireworkDirectionSample {
  const safeU = Number.isFinite(u) ? Math.min(1, Math.max(0, u)) : 0.5
  const safeV = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5
  const safeIndex = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0
  const safeCount = Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1

  const theta = 2 * Math.PI * safeU
  const phi = Math.acos(2 * safeV - 1)
  let x = Math.sin(phi) * Math.cos(theta)
  let y = Math.cos(phi)
  let z = Math.sin(phi) * Math.sin(theta)
  let speedScale = 1

  if (pattern === 'heart' || pattern === 'star' || pattern === 'smiley') {
    const [px, py] = getShapePoint(pattern, safeIndex, safeCount)
    const length = Math.hypot(px, py) || 1
    return { direction: [px / length, py / length, 0], speedScale: length }
  }

  // Peony and chrysanthemum shells need an even spherical star field. Purely
  // random directions create visible clumps and empty holes, especially on
  // mobile-sized canvases. A golden-angle distribution keeps the flower full
  // while a tiny seeded sample jitter prevents a mechanically perfect look.
  if (pattern === 'peony' || pattern === 'chrysanthemum' || pattern === 'glitter') {
    const shellY = 1 - 2 * ((safeIndex + 0.5) / safeCount)
    const shellRadius = Math.sqrt(Math.max(0, 1 - shellY * shellY))
    const shellTheta = safeIndex * 2.399963229728653 + (safeU - 0.5) * 0.12
    x = Math.cos(shellTheta) * shellRadius
    y = shellY
    z = Math.sin(shellTheta) * shellRadius
  }

  if (pattern === 'crossette' && depth > 0) {
    // Secondary stars split into four perpendicular spokes; depth prevents recursion.
    const branchAngle = (safeIndex % 4) * (Math.PI / 2) + (safeU - 0.5) * 0.08
    x = Math.cos(branchAngle)
    y = (safeV - 0.5) * 0.12
    z = Math.sin(branchAngle)
  } else if (pattern === 'chrysanthemum') {
    // Chrysanthemum: tight, dense radial spokes with slight speed staggering.
    speedScale = 0.88 + safeV * 0.28
  } else if (pattern === 'kamuro') {
    // Kamuro stars leave the shell on a broad crown before gravity pulls them down.
    y = y * 0.42 - 0.38
    speedScale = 0.72 + safeV * 0.18
  } else if (pattern === 'falling-leaves') {
    // Slow, broad distribution; gravity and low initial speed create drifting leaves.
    y = y * 0.85 - 0.12
    speedScale = 0.42 + safeV * 0.24
  } else if (pattern === 'bees') {
    // Compact energetic stars; the renderer adds irregular per-star velocity.
    speedScale = 1.25 + safeU * 0.48
  } else if (pattern === 'darting-stars') {
    // Fast stars with deliberately uneven speed, unlike a uniform peony shell.
    speedScale = 1.35 + Math.abs(Math.sin(safeIndex * 2.17 + safeU * 6.28)) * 0.62
  } else if (pattern === 'fountain') {
    const angle = (safeU - 0.5) * 1.15
    x = Math.sin(angle)
    y = 0.72 + safeV * 0.28
    z = Math.cos(angle) * 0.25
  } else if (pattern === 'ring') {
    // The default camera looks toward the scene along the Z axis. Keep the
    // ring in the camera-facing XY plane; an XZ ring is almost edge-on.
    const ringAngle = theta
    x = Math.cos(ringAngle)
    y = Math.sin(ringAngle)
    z = (safeV - 0.5) * 0.03
  } else if (pattern === 'double-ring') {
    // Two crisp concentric planar rings: inner 40% at 0.56x speed, outer 60% at 1.0x speed.
    const innerCount = Math.max(1, Math.round(safeCount * 0.4))
    const outerCount = Math.max(1, safeCount - innerCount)
    const isInner = safeIndex < innerCount
    const ringIndex = isInner ? safeIndex : safeIndex - innerCount
    const ringTotal = isInner ? innerCount : outerCount
    const ringAngle = (ringIndex / ringTotal) * Math.PI * 2 + (safeU - 0.5) * 0.05
    // Both concentric rings face the default camera instead of lying flat
    // in the ground plane, where perspective would collapse them to a line.
    x = Math.cos(ringAngle)
    y = Math.sin(ringAngle)
    z = (safeV - 0.5) * 0.03
    speedScale = isInner ? 0.56 : 1
  } else if (pattern === 'double') {
    if (safeIndex % 2 === 0) speedScale = 0.62
  } else if (pattern === 'pistil') {
    // Tight spherical inner pistil core (30%) inside an even outer peony shell (70%).
    const coreCount = Math.max(1, Math.round(safeCount * 0.3))
    const outerCount = Math.max(1, safeCount - coreCount)
    const isCore = safeIndex < coreCount
    const localIndex = isCore ? safeIndex : safeIndex - coreCount
    const localCount = isCore ? coreCount : outerCount
    const shellY = 1 - 2 * ((localIndex + 0.5) / localCount)
    const shellRadius = Math.sqrt(Math.max(0, 1 - shellY * shellY))
    const shellTheta = localIndex * 2.399963229728653 + (safeU - 0.5) * 0.12
    x = Math.cos(shellTheta) * shellRadius
    y = shellY
    z = Math.sin(shellTheta) * shellRadius
    speedScale = isCore ? 0.42 : 1
  } else if (pattern === 'salute') {
    speedScale = 0.45 + safeV * 0.7
  } else if (pattern === 'glitter') {
    speedScale = 0.9 + safeV * 0.18
  } else if (pattern === 'rainbow-cloud') {
    // A broad, gently twisted canopy: staggered color bands are added by the renderer.
    const twist = (safeV - 0.5) * 0.72
    const twistedX = x * Math.cos(twist) - z * Math.sin(twist)
    const twistedZ = x * Math.sin(twist) + z * Math.cos(twist)
    x = twistedX
    z = twistedZ
    y *= 0.68
    speedScale = 0.9 + safeV * 0.16
  } else if (pattern === 'brocade') {
    // Broad crown: a shallow vertical spread lets gravity create the hanging canopy.
    y *= 0.42
  } else if (pattern === 'willow' || pattern === 'horsetail') {
    if (pattern === 'willow') y = y * 0.55 - 0.25
    else y = -Math.abs(y) * 2.4
  } else if (pattern === 'palm') {
    // Seven broad comet arms: far fewer, thicker rays than a spherical peony.
    const branchCount = Math.min(7, safeCount)
    const branch = safeIndex % branchCount
    // 主枝在朝向观众的平面里张开成树冠，略带前后层次。
    const branchAngle = Math.PI / 2 + (branch / branchCount) * Math.PI * 2 + (safeU - 0.5) * 0.09
    x = Math.cos(branchAngle)
    y = Math.sin(branchAngle) * 0.75 + 0.42
    z = Math.sin(branch * 2.3) * 0.3 + (safeU - 0.5) * 0.05
    // 同一主枝上的星快慢不一，连成一根粗枝。
    speedScale = 0.55 + ((Math.floor(safeIndex / branchCount) * 0.618) % 1) * 0.55
  } else if (pattern === 'multi-break') {
    y = y * 0.82 + (safeIndex % 2 === 0 ? 0.18 : -0.18)
  }

  const length = Math.hypot(x, y, z) || 1
  return {
    direction: [x / length, y / length, z / length],
    speedScale,
  }
}

/** Particle density is part of the firework's silhouette, not just a quality setting. */
export function getFireworkBurstParticleCount(
  presetId: string,
  pattern: FireworkPattern,
  baseCount: number,
  depth = 0,
): number {
  if (!Number.isFinite(baseCount) || baseCount <= 0) return 0
  const safeBase = Math.floor(baseCount)
  if (depth > 0) return Math.min(safeBase, Math.max(18, Math.round(safeBase * 0.12)))
  if (presetId === 'crossette') return Math.min(safeBase, Math.max(7, Math.round(safeBase * 0.08)))
  if (presetId === 'palm') return Math.min(safeBase, Math.max(7, Math.round(safeBase * 0.12)))
  if (presetId === 'dahlia') return Math.min(safeBase, Math.max(12, Math.round(safeBase * 0.55)))
  if (pattern === 'salute') return Math.min(safeBase, Math.max(12, Math.round(safeBase * 0.35)))
  if (pattern === 'comet') return Math.max(1, Math.round(safeBase * 0.62))
  return safeBase
}

/** Lifetimes distinguish brief crackling inserts from long-burning trailing stars. */
export function getFireworkParticleLifetime(
  pattern: FireworkPattern,
  depth: number,
  random: number,
  lifeScale: number,
): number {
  const r = Number.isFinite(random) ? Math.min(1, Math.max(0, random)) : 0.5
  const scale = Number.isFinite(lifeScale) && lifeScale > 0 ? lifeScale : 1
  if (depth > 0 && pattern === 'crackle') return (0.12 + r * 0.18) * scale
  if (pattern === 'heart' || pattern === 'star' || pattern === 'smiley') return (1.7 + r * 0.3) * scale
  if (pattern === 'salute') return (0.18 + r * 0.4) * scale
  if (pattern === 'bees' || pattern === 'darting-stars') return (0.48 + r * 0.5) * scale
  if (pattern === 'falling-leaves') return (2.1 + r * 1.1) * scale
  if (pattern === 'kamuro') return (2.8 + r * 1.4) * scale
  if (pattern === 'chrysanthemum') return (2.2 + r * 0.9) * scale
  if (depth > 0) return (0.75 + r * 0.55) * scale
  return (1.8 + r * 1.25) * scale
}

/** Sampling interval controls how much real motion is retained in each visible tail. */
export function getFireworkTrailSampleInterval(pattern: FireworkPattern): number {
  if (pattern === 'willow' || pattern === 'brocade' || pattern === 'horsetail') return 0.055
  if (pattern === 'crackle' || pattern === 'bees' || pattern === 'darting-stars') return 0.025
  if (pattern === 'kamuro' || pattern === 'falling-leaves') return 0.065
  if (pattern === 'chrysanthemum') return 0.06
  return 0.048
}


/** Stable color-band assignment for the dedicated rainbow-cloud effect. */
export function getRainbowCloudColor(index: number, count: number): string {
  const palette = ['#ff4b55', '#ff9b38', '#ffe36a', '#65e58b', '#48c9ff', '#7778ff', '#d77bff']
  const safeCount = Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1
  const safeIndex = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0
  const band = ((safeIndex / safeCount) * 5.2 + Math.sin(safeIndex * 2.399) * 0.12) % 1
  const scaled = band * (palette.length - 1)
  const left = Math.floor(scaled)
  const mix = scaled - left
  const parse = (hex: string) => [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16))
  const a = parse(palette[left])
  const b = parse(palette[Math.min(left + 1, palette.length - 1)])
  const channels = a.map((value, channel) => Math.round(value + (b[channel] - value) * mix))
  return '#' + channels.map(value => value.toString(16).padStart(2, '0')).join('')
}


/** Per-star scale breaks the uniform "same-sized dots" look without changing particle count. */
/** Keep burning stars visibly hot while still fading smoothly toward extinction. */
export function getFireworkStarBrightness(pattern: FireworkPattern, age: number, maxLife: number): number {
  const safeAge = Number.isFinite(age) ? Math.max(0, age) : 0
  const safeLife = Number.isFinite(maxLife) && maxLife > 0 ? maxLife : 1
  const remaining = Math.min(1, Math.max(0, 1 - safeAge / safeLife))
  const fastBurn = pattern === 'bees' || pattern === 'darting-stars' || pattern === 'crackle' || pattern === 'strobe'
  const brightness = fastBurn
    ? 1.12 + 0.18 * Math.sqrt(remaining)
    : 1.22 + 0.18 * Math.sqrt(remaining)
  return Math.min(1.45, Math.max(1.05, brightness))
}

export function getFireworkStarSizeScale(random: number): number {
  const value = Number.isFinite(random) ? Math.min(1, Math.max(0, random)) : 0.5
  return 0.72 + value * 0.62
}

/** Burning stars retain their silhouette early, then contract as their fuel is exhausted. */
export function getFireworkStarLifeSizeScale(pattern: FireworkPattern, age: number, maxLife: number): number {
  const safeAge = Number.isFinite(age) ? Math.max(0, age) : 0
  const safeLife = Number.isFinite(maxLife) && maxLife > 0 ? maxLife : 1
  const remaining = Math.min(1, Math.max(0, 1 - safeAge / safeLife))
  const start = pattern === 'willow' || pattern === 'kamuro' || pattern === 'horsetail' || pattern === 'brocade' ? 0.16 : 0.24
  const progress = Math.min(1, Math.max(0, (start - remaining) / start))
  const eased = progress * progress * (3 - 2 * progress)
  const contraction = pattern === 'bees' || pattern === 'darting-stars' || pattern === 'crackle' ? 0.24 : 0.32
  return 1 - eased * contraction
}

/** Bright but tapered trails retain a hot core and fade naturally toward the tail. */
export function getFireworkTrailIntensity(trailScale: number, segmentIndex: number, segmentCount: number): number {
  const scale = Number.isFinite(trailScale) ? Math.min(2.6, Math.max(0, trailScale)) : 1
  const count = Number.isFinite(segmentCount) ? Math.max(1, Math.floor(segmentCount)) : 1
  const index = Number.isFinite(segmentIndex) ? Math.min(count - 1, Math.max(0, Math.floor(segmentIndex))) : 0
  const taper = 1 - index / count
  return taper * 0.52 * scale
}

/** Per-effect gravity tuning keeps slow drifting leaves distinct from fast darting stars. */
export function getFireworkGravityScale(pattern: FireworkPattern): number {
  if (pattern === 'falling-leaves') return 1.55
  if (pattern === 'kamuro' || pattern === 'willow' || pattern === 'brocade') return 1.18
  if (pattern === 'bees') return 0.82
  if (pattern === 'darting-stars') return 0.68
  return 1
}

/** Inject the per-particle size attribute using a real GLSL newline. */
export function injectSparkSizeAttribute(vertexShader: string): string {
  if (!vertexShader.includes('#include <common>')) {
    throw new Error('Three.js vertex shader is missing the common include.')
  }
  return vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aSparkSize;')
    .replace('gl_PointSize = size;', 'gl_PointSize = size * aSparkSize;')
}


/** Pattern-specific lateral acceleration adds organic drift without random frame noise. */
export function getFireworkLateralAcceleration(
  pattern: FireworkPattern,
  age: number,
  index: number,
  out: [number, number] = [0, 0],
): [number, number] {
  const t = Number.isFinite(age) ? Math.max(0, age) : 0
  const i = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0
  const phase = i * 2.399
  if (pattern === 'falling-leaves') {
    out[0] = Math.sin(t * 3.1 + phase) * 0.72
    out[1] = Math.cos(t * 2.4 + phase) * 0.28
  } else if (pattern === 'peony' || pattern === 'chrysanthemum' || pattern === 'ring' || pattern === 'double-ring' || pattern === 'pistil' || pattern === 'glitter' || pattern === 'rainbow-cloud') {
    const strength = pattern === 'chrysanthemum' ? 0.24 : pattern === 'rainbow-cloud' ? 0.2 : 0.13
    out[0] = Math.sin(t * 2.7 + phase) * strength
    out[1] = Math.cos(t * 2.15 + phase * 1.31) * strength * 0.72
  } else if (pattern === 'bees') {
    out[0] = Math.sin(t * 17 + phase) * 1.9
    out[1] = Math.cos(t * 13 + phase * 1.7) * 1.4
  } else if (pattern === 'darting-stars') {
    out[0] = Math.sin(t * 10 + phase) * 1.15
    out[1] = Math.cos(t * 8.5 + phase * 1.3) * 0.9
  } else {
    out[0] = 0
    out[1] = 0
  }
  return out
}

/** A subtle irregular burn is distinct from the stronger dedicated strobe pattern. */
export function getFireworkBurnFlicker(pattern: FireworkPattern, age: number, index: number): number {
  const t = Number.isFinite(age) ? Math.max(0, age) : 0
  const i = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0
  if (pattern === 'glitter') {
    const wave = 0.5 + 0.5 * Math.sin(t * 34 + i * 2.71)
    return 0.42 + 0.58 * wave * wave
  }
  if (pattern === 'bees' || pattern === 'darting-stars') {
    return 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(t * 23 + i * 1.91))
  }
  if (pattern === 'willow' || pattern === 'horsetail' || pattern === 'kamuro') {
    return 0.88 + 0.12 * (0.5 + 0.5 * Math.sin(t * 8 + i * 0.73))
  }
  return 1
}


/** Pattern-aware tail envelope: bright near the star, softer toward old trail samples. */
export function getFireworkTrailProfile(
  pattern: FireworkPattern,
  segmentIndex: number,
  segmentCount: number,
  remainingLife: number,
): number {
  const count = Number.isFinite(segmentCount) ? Math.max(1, Math.floor(segmentCount)) : 1
  const index = Number.isFinite(segmentIndex) ? Math.min(count - 1, Math.max(0, Math.floor(segmentIndex))) : 0
  const life = Number.isFinite(remainingLife) ? Math.min(1, Math.max(0, remainingLife)) : 0
  const distance = index / count
  const exponent = pattern === 'willow' || pattern === 'kamuro' || pattern === 'horsetail' || pattern === 'brocade'
    ? 1.18
    : pattern === 'bees' || pattern === 'darting-stars' || pattern === 'crackle'
      ? 2.15
      : pattern === 'chrysanthemum'
        ? 1.55
        : 1.72
  const tail = Math.pow(1 - distance, exponent)
  const burn = pattern === 'willow' || pattern === 'kamuro' || pattern === 'horsetail' || pattern === 'brocade'
    ? 0.58 + 0.42 * Math.sqrt(life)
    : 0.28 + 0.72 * life
  return tail * burn
}


/** World-space ribbon width: broad burning tails for long effects, tight sparks for fast effects. */
export function getFireworkTrailWidth(pattern: FireworkPattern, segmentIndex: number, segmentCount: number, trailScale: number): number {
  const count = Number.isFinite(segmentCount) ? Math.max(1, Math.floor(segmentCount)) : 1
  const index = Number.isFinite(segmentIndex) ? Math.min(count - 1, Math.max(0, Math.floor(segmentIndex))) : 0
  const scale = Number.isFinite(trailScale) ? Math.min(2.6, Math.max(0, trailScale)) : 1
  const longBurn = pattern === 'willow' || pattern === 'kamuro' || pattern === 'horsetail' || pattern === 'brocade'
  const fast = pattern === 'bees' || pattern === 'darting-stars' || pattern === 'crackle'
  const base = longBurn ? 0.13 : fast ? 0.055 : 0.09
  const taper = 1 - 0.78 * (index / count)
  return Math.min(0.22, Math.max(0.012, base * scale * taper))
}


/** Build a stable ribbon side vector; camera-parallel trails must not collapse to zero area. */
export function getFireworkTrailSide(
  tangent: [number, number, number],
  viewDirection: [number, number, number],
): [number, number, number] {
  const finite = (value: number) => Number.isFinite(value) ? value : 0
  const tx = finite(tangent[0]), ty = finite(tangent[1]), tz = finite(tangent[2])
  const vx = finite(viewDirection[0]), vy = finite(viewDirection[1]), vz = finite(viewDirection[2])
  const cross = (ax: number, ay: number, az: number, bx: number, by: number, bz: number): [number, number, number] => [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]
  let side = cross(tx, ty, tz, vx, vy, vz)
  let length = Math.hypot(...side)
  if (length < 1e-7) {
    side = cross(tx, ty, tz, 0, 1, 0)
    length = Math.hypot(...side)
  }
  if (length < 1e-7) {
    side = cross(tx, ty, tz, 0, 0, 1)
    length = Math.hypot(...side)
  }
  if (length < 1e-7) return [1, 0, 0]
  return [side[0] / length, side[1] / length, side[2] / length]
}


/** Only crossette stars split individually; multi-break is a timed shell-level second burst. */
export function shouldTriggerParticleSplit(
  pattern: FireworkPattern,
  depth: number,
  hasSplit: boolean,
  remainingLifeRatio: number,
): boolean {
  const remaining = Number.isFinite(remainingLifeRatio) ? Math.min(1, Math.max(0, remainingLifeRatio)) : 1
  return pattern === 'crossette' && depth === 0 && !hasSplit && remaining <= 0.52
}


/** Offset the delayed multi-break shell into a visibly lower second layer. */
export function getMultiBreakSecondaryOffset(u: number, v: number, w: number): [number, number, number] {
  const sample = (value: number) => Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.5
  return [
    (sample(u) - 0.5) * 0.9,
    -1.35 + (sample(v) - 0.5) * 0.4,
    (sample(w) - 0.5) * 0.9,
  ]
}


/** Pattern-specific aerodynamic damping: heavy hanging stars settle differently from fast inserts. */
export function getFireworkAirResistanceScale(pattern: FireworkPattern): number {
  if (pattern === 'falling-leaves') return 1.42
  if (pattern === 'kamuro') return 1.24
  if (pattern === 'brocade' || pattern === 'willow' || pattern === 'horsetail') return 1.12
  if (pattern === 'bees') return 0.78
  if (pattern === 'darting-stars') return 0.68
  if (pattern === 'crackle') return 1.28
  return 1
}


export type FireworkThermalMix = { whiteCore: number; ember: number }

/** White-hot fuel core cools into the shell color, then a dim red ember. */
function smoothUnit(value: number): number {
  return value * value * (3 - 2 * value)
}

export function getFireworkThermalMix(
  age: number,
  maxLife: number,
  out: FireworkThermalMix = { whiteCore: 0, ember: 0 },
): FireworkThermalMix {
  const life = Number.isFinite(maxLife) && maxLife > 0 ? maxLife : 1
  const time = Number.isFinite(age) ? Math.max(0, age) : 0
  const progress = Math.min(1, time / life)
  out.whiteCore = 0.68 * (1 - smoothUnit(Math.min(1, progress / 0.16)))
  out.ember = 0.88 * smoothUnit(Math.max(0, Math.min(1, (progress - 0.72) / 0.28)))
  return out
}

/** Stable per-star shimmer: deterministic across frames and bounded to [0.5, 1]. */
export function getFireworkStableFlicker(elapsedTime: number, particleId: number): number {
  const time = Number.isFinite(elapsedTime) ? elapsedTime : 0
  const id = Number.isFinite(particleId) ? particleId : 0
  return 0.75 + 0.25 * Math.sin(time * 18 + id)
}

/** Keep RGB vertex values inside a controlled HDR range before they reach the GPU. */
export function clampFireworkHdrChannel(value: number, max = 1.8): number {
  const limit = Number.isFinite(max) ? Math.max(0, Math.min(1.8, max)) : 1.8
  return Number.isFinite(value) ? Math.max(0, Math.min(limit, value)) : 0
}

/** Deterministic, irregular late-fuel shimmer; zero during the stable main burn. */
export function getFireworkEndFlicker(pattern: FireworkPattern, age: number, maxLife: number, index: number): number {
  const life = Number.isFinite(maxLife) && maxLife > 0 ? maxLife : 1
  const time = Number.isFinite(age) ? Math.max(0, age) : 0
  const star = Number.isFinite(index) ? Math.max(0, Math.floor(index)) : 0
  const progress = Math.min(1, time / life)
  const envelope = Math.max(0, Math.min(1, (progress - 0.66) / 0.34))
  if (envelope <= 0) return 1
  const fast = pattern === 'bees' || pattern === 'darting-stars' || pattern === 'crackle' || pattern === 'glitter'
  const phase = time * (fast ? 43 : 27) + star * 2.399
  const noise = 0.5 + 0.28 * Math.sin(phase) + 0.22 * Math.sin(phase * 1.73 + star * 0.61)
  const amplitude = fast ? 0.58 : 0.38
  return Math.max(0.24, 1 - envelope * amplitude * (1 - Math.max(0, Math.min(1, noise))))
}

/** Breaks uniform launch energy while retaining pattern-specific velocity character. */
export function getFireworkVelocityVariation(pattern: FireworkPattern, u: number, v: number): number {
  const a = Number.isFinite(u) ? Math.min(1, Math.max(0, u)) : 0.5
  const b = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5
  // 图案弹的星体速度必须几乎一致，否则轮廓会糊掉。
  const spread = pattern === 'heart' || pattern === 'star' || pattern === 'smiley' ? 0.05
    : pattern === 'chrysanthemum' ? 0.16
    : pattern === 'willow' || pattern === 'kamuro' || pattern === 'brocade' ? 0.34
      : pattern === 'bees' || pattern === 'darting-stars' ? 0.48
        : pattern === 'crackle' ? 0.38 : 0.42
  const variation = (a - 0.5) * spread + Math.sin((b + 0.13) * Math.PI * 2) * spread * 0.22
  return Math.min(1.28, Math.max(0.72, 1 + variation))
}
