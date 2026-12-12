import { Vector3 } from 'three'

const GRAVITY = 5.2
const FRAME_DRAG = 0.985
const MAX_STEP_SECONDS = 0.04

/**
 * Integrate one particle step using seconds, not frame counts.
 * The input vectors are mutated to avoid per-frame allocations.
 */
export function stepParticle(position: Vector3, velocity: Vector3, deltaSeconds: number): void {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return
  const dt = Math.min(deltaSeconds, MAX_STEP_SECONDS)
  velocity.y -= GRAVITY * dt
  velocity.multiplyScalar(Math.pow(FRAME_DRAG, dt * 60))
  position.addScaledVector(velocity, dt)
}
