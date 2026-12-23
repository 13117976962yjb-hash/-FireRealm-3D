import { Vector3 } from 'three'

export const GRAVITY = 5.2
const MAX_STEP_SECONDS = 0.04

/** Return a safe spawn count without exceeding the active-particle budget. */
export function getAllowedParticleCount(requested: number, active: number, limit: number): number {
  if (![requested, active, limit].every(Number.isFinite)) return 0
  return Math.max(0, Math.min(Math.floor(requested), Math.floor(limit) - Math.max(0, Math.floor(active))))
}

/**
 * Integrate one particle step using seconds, not frame counts.
 * The input vectors are mutated to avoid per-frame allocations.
 */
export function stepParticle(position: Vector3, velocity: Vector3, deltaSeconds: number, gravityScale = 1, airResistanceScale = 1): void {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return
  if (![position.x, position.y, position.z, velocity.x, velocity.y, velocity.z].every(Number.isFinite)) {
    position.set(0, -10000, 0)
    velocity.set(0, 0, 0)
    return
  }
  const dt = Math.min(deltaSeconds, MAX_STEP_SECONDS)
  const safeGravityScale = Number.isFinite(gravityScale) ? Math.max(0, Math.min(3, gravityScale)) : 1
  const safeAirResistance = Number.isFinite(airResistanceScale) ? Math.max(0, Math.min(3, airResistanceScale)) : 1
  velocity.y -= GRAVITY * safeGravityScale * dt
  // Quadratic drag grows with speed: fast outer stars brake harder, then settle
  // into a gravity-led hanging fall instead of keeping a constant ballistic arc.
  const speed = velocity.length()
  const dragRate = 0.907 * safeAirResistance * (0.7 + Math.min(speed, 32) * 0.018)
  velocity.multiplyScalar(Math.exp(-dragRate * dt))
  position.addScaledVector(velocity, dt)
  if (![position.x, position.y, position.z, velocity.x, velocity.y, velocity.z].every(Number.isFinite)) {
    position.set(0, -10000, 0)
    velocity.set(0, 0, 0)
  }
}

/** Calculate the vertical launch speed needed to reach the requested burst altitude. */
export function getRocketLaunchSpeed(startY: number, targetY: number, gravity = GRAVITY): number {
  if (![startY, targetY, gravity].every(Number.isFinite) || gravity <= 0) return 0
  const height = Math.max(4, Math.min(42, targetY - startY))
  return Math.sqrt(2 * gravity * height)
}


/** Advance a launch rocket under gravity and report when it reaches its apex. */
export function stepRocket(position: Vector3, velocity: Vector3, deltaSeconds: number): boolean {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return false
  if (![position.x, position.y, position.z, velocity.x, velocity.y, velocity.z].every(Number.isFinite)) {
    position.set(0, -10000, 0)
    velocity.set(0, 0, 0)
    return true
  }
  const dt = Math.min(deltaSeconds, MAX_STEP_SECONDS)
  velocity.y -= GRAVITY * dt
  position.addScaledVector(velocity, dt)
  if (![position.x, position.y, position.z, velocity.x, velocity.y, velocity.z].every(Number.isFinite)) {
    position.set(0, -10000, 0)
    velocity.set(0, 0, 0)
    return true
  }
  return velocity.y <= 0
}
