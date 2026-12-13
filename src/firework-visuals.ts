import type { FireworkPattern } from './fireworks'

export type FireworkDirectionSample = {
  direction: [number, number, number]
  speedScale: number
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

  if (pattern === 'crossette' && depth > 0) {
    // Secondary stars split into four perpendicular spokes; depth prevents recursion.
    const branchAngle = (safeIndex % 4) * (Math.PI / 2) + (safeU - 0.5) * 0.08
    x = Math.cos(branchAngle)
    y = (safeV - 0.5) * 0.12
    z = Math.sin(branchAngle)
  } else if (pattern === 'fountain') {
    const angle = (safeU - 0.5) * 1.15
    x = Math.sin(angle)
    y = 0.72 + safeV * 0.28
    z = Math.cos(angle) * 0.25
  } else if (pattern === 'ring') {
    y = (safeV - 0.5) * 0.03
  } else if (pattern === 'double') {
    if (safeIndex % 2 === 0) speedScale = 0.62
  } else if (pattern === 'brocade') {
    // Broad, gently drooping crown: it hangs before gravity carries it down.
    y = -Math.abs(y) * 0.42
    speedScale = 0.72
  } else if (pattern === 'willow' || pattern === 'horsetail') {
    const downwardBias = pattern === 'horsetail' ? 2.4 : 1.3
    y = -Math.abs(y) * downwardBias
  } else if (pattern === 'palm') {
    // Seven broad comet arms: far fewer, thicker rays than a spherical peony.
    const branchCount = Math.min(7, safeCount)
    const branch = safeIndex % branchCount
    const branchAngle = (branch / branchCount) * Math.PI * 2 + (safeU - 0.5) * 0.12
    x = Math.cos(branchAngle)
    z = Math.sin(branchAngle)
    y = 0.2 + safeV * 0.4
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
  if (depth > 0) return (0.75 + r * 0.55) * scale
  return (1.8 + r * 1.25) * scale
}

/** Sampling interval controls how much real motion is retained in each visible tail. */
export function getFireworkTrailSampleInterval(pattern: FireworkPattern): number {
  if (pattern === 'willow' || pattern === 'brocade' || pattern === 'horsetail') return 0.055
  if (pattern === 'crackle') return 0.025
  return 0.035
}
