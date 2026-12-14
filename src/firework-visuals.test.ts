import { describe, expect, it } from 'vitest'
import { injectSparkSizeAttribute } from './firework-visuals'

describe('spark size shader injection', () => {
  it('uses a real newline after the common include', () => {
    const source = '#include <common>\nvoid main() { gl_PointSize = size; }'
    const result = injectSparkSizeAttribute(source)
    expect(result).toContain('#include <common>\nattribute float aSparkSize;')
    expect(result).not.toContain('\\nattribute float aSparkSize;')
    expect(result).toContain('gl_PointSize = size * aSparkSize;')
  })

  it('fails clearly if Three.js changes the expected shader anchor', () => {
    expect(() => injectSparkSizeAttribute('void main() {}')).toThrow('missing the common include')
  })
})


import { getFireworkBurnFlicker, getFireworkLateralAcceleration } from './firework-visuals'

describe('pattern-specific firework motion and burn', () => {
  it('adds deterministic leaf drift and keeps ordinary shells radial', () => {
    const first = getFireworkLateralAcceleration('falling-leaves', 0.7, 12)
    expect(first).toEqual(getFireworkLateralAcceleration('falling-leaves', 0.7, 12))
    expect(Math.hypot(...first)).toBeGreaterThan(0)
    expect(getFireworkLateralAcceleration('peony', 0.7, 12)).toEqual([0, 0])
  })

  it('gives bees and darting stars quicker lateral motion than leaves', () => {
    const leaves = getFireworkLateralAcceleration('falling-leaves', 0.4, 3)
    const bees = getFireworkLateralAcceleration('bees', 0.4, 3)
    expect(Math.hypot(...bees)).toBeGreaterThan(Math.hypot(...leaves))
    expect(getFireworkLateralAcceleration('darting-stars', 0.4, 3)).not.toEqual([0, 0])
  })

  it('keeps long-burning tails subtly irregular without replacing strobe behavior', () => {
    expect(getFireworkBurnFlicker('willow', 0.3, 4)).toBeGreaterThanOrEqual(0.88)
    expect(getFireworkBurnFlicker('willow', 0.3, 4)).toBeLessThanOrEqual(1)
    expect(getFireworkBurnFlicker('peony', 0.3, 4)).toBe(1)
  })
})
