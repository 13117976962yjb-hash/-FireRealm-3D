import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { stepParticle } from './physics'

describe('三维粒子物理', () => {
  it('重力会使粒子产生向下加速度', () => {
    const position = new Vector3(0, 10, 0)
    const velocity = new Vector3(0, 0, 0)

    stepParticle(position, velocity, 1 / 60)

    expect(velocity.y).toBeLessThan(0)
    expect(position.y).toBeLessThan(10)
  })

  it('阻力会逐步降低粒子速度', () => {
    const position = new Vector3()
    const velocity = new Vector3(10, 0, 0)

    stepParticle(position, velocity, 1 / 60)

    expect(velocity.x).toBeGreaterThan(0)
    expect(velocity.x).toBeLessThan(10)
    expect(position.x).toBeGreaterThan(0)
  })

  it('零时间或负时间不会改变粒子状态', () => {
    const position = new Vector3(1, 2, 3)
    const velocity = new Vector3(4, 5, 6)
    const originalPosition = position.clone()
    const originalVelocity = velocity.clone()

    stepParticle(position, velocity, 0)
    stepParticle(position, velocity, -1)

    expect(position.equals(originalPosition)).toBe(true)
    expect(velocity.equals(originalVelocity)).toBe(true)
  })

  it('单步积分时间不会超过安全上限', () => {
    const positionA = new Vector3()
    const velocityA = new Vector3(1, 2, 3)
    const positionB = new Vector3()
    const velocityB = new Vector3(1, 2, 3)

    stepParticle(positionA, velocityA, 1)
    stepParticle(positionB, velocityB, 0.04)

    expect(positionA.distanceTo(positionB)).toBeLessThan(1e-10)
    expect(velocityA.distanceTo(velocityB)).toBeLessThan(1e-10)
  })
})
