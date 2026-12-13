import { Vector3 } from 'three'

export type SmokePuff = {
  position: Vector3
  velocity: Vector3
  age: number
  life: number
}

/** Create a small, low-energy smoke cloud around an aerial burst. */
export function createSmokePuffs(origin: Vector3, count = 9, random: () => number = Math.random): SmokePuff[] {
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.min(16, Math.floor(count))) : 0
  return Array.from({ length: safeCount }, () => {
    const angle = random() * Math.PI * 2
    const spread = 0.15 + random() * 0.55
    return {
      position: origin.clone().add(new Vector3(Math.cos(angle) * spread, (random() - 0.5) * 0.45, Math.sin(angle) * spread)),
      velocity: new Vector3(Math.cos(angle) * (0.12 + random() * 0.22), 0.18 + random() * 0.3, Math.sin(angle) * (0.12 + random() * 0.22)),
      age: 0,
      life: 2.4 + random() * 1.2,
    }
  })
}

/** Slowly lift and diffuse smoke without allocating new vectors each frame. */
export function stepSmokePuff(puff: SmokePuff, deltaSeconds: number): boolean {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return puff.age < puff.life
  const dt = Math.min(deltaSeconds, 0.04)
  puff.age += dt
  puff.velocity.y += 0.24 * dt
  puff.velocity.multiplyScalar(Math.exp(-0.22 * dt))
  puff.position.addScaledVector(puff.velocity, dt)
  return puff.age < puff.life
}
