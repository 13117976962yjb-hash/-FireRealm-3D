import { describe, expect, it } from 'vitest'
import { GROUND_EFFECTS, sampleGroundEffect, type GroundEffectKind } from './ground-effects'

const half = () => 0.5

describe('地面类烟花几何', () => {
  it('每种效果都产生有限的位置和速度', () => {
    for (const kind of Object.keys(GROUND_EFFECTS) as GroundEffectKind[]) {
      const sample = sampleGroundEffect(kind, 3, 20, 1.2, half)
      expect([...sample.offset, ...sample.velocity].every(Number.isFinite)).toBe(true)
    }
  })

  it('瀑布横向铺开并向下落', () => {
    const left = sampleGroundEffect('waterfall', 0, 60, 0, half)
    const right = sampleGroundEffect('waterfall', 59, 60, 0, half)
    expect(right.offset[0] - left.offset[0]).toBeGreaterThan(18)
    expect(left.velocity[1]).toBeLessThanOrEqual(0)
  })

  it('车轮花沿切线甩出', () => {
    const { offset, velocity } = sampleGroundEffect('wheel', 1, 24, 0.7, half)
    expect(offset[0] * velocity[0] + offset[1] * velocity[1]).toBeCloseTo(0)
  })
})
