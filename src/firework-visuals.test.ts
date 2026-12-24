import { describe, expect, it } from 'vitest'
import { getFireworkAirResistanceScale, getMultiBreakSecondaryOffset, injectSparkSizeAttribute, getFireworkLateralAcceleration, getFireworkThermalMix } from './firework-visuals'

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


import { getFireworkBurnFlicker, getFireworkLateralAcceleration, getFireworkStarBrightness } from './firework-visuals'

describe('pattern-specific firework motion and burn', () => {
  it('keeps star size stable early and contracts it near fuel exhaustion', async () => {
    const { getFireworkStarLifeSizeScale } = await import('./firework-visuals')
    expect(getFireworkStarLifeSizeScale('peony', 0, 3)).toBe(1)
    expect(getFireworkStarLifeSizeScale('peony', 1.5, 3)).toBe(1)
    expect(getFireworkStarLifeSizeScale('peony', 2.9, 3)).toBeLessThan(0.72)
    expect(getFireworkStarLifeSizeScale('willow', 2.9, 3)).toBeGreaterThan(getFireworkStarLifeSizeScale('peony', 2.9, 3))
    expect(getFireworkStarLifeSizeScale('peony', Number.NaN, 0)).toBe(1)
  })

  it('keeps the burning core bright and bounds its intensity over the full lifetime', () => {
    const fresh = getFireworkStarBrightness('peony', 0, 3)
    const late = getFireworkStarBrightness('peony', 2.8, 3)
    expect(fresh).toBeGreaterThan(late)
    expect(fresh).toBeLessThanOrEqual(1.45)
    expect(late).toBeGreaterThanOrEqual(1.15)
    expect(getFireworkStarBrightness('bees', 0, 3)).toBeLessThan(fresh)
    expect(getFireworkStarBrightness('peony', Number.NaN, 0)).toBe(1.4)
  })

  it('adds deterministic drift while preserving the shell silhouette', () => {
    const first = getFireworkLateralAcceleration('falling-leaves', 0.7, 12)
    expect(first).toEqual(getFireworkLateralAcceleration('falling-leaves', 0.7, 12))
    expect(Math.hypot(...first)).toBeGreaterThan(0)
    expect(getFireworkLateralAcceleration('peony', 0.7, 12)).toEqual(getFireworkLateralAcceleration('peony', 0.7, 12))
    expect(Math.hypot(...getFireworkLateralAcceleration('peony', 0.7, 12))).toBeGreaterThan(0)
    expect(getFireworkLateralAcceleration('comet', 0.7, 12)).toEqual([0, 0])
  })

  it('gives bees and darting stars quicker lateral motion than leaves', () => {
    const leaves = getFireworkLateralAcceleration('falling-leaves', 0.4, 3)
    const bees = getFireworkLateralAcceleration('bees', 0.4, 3)
    expect(Math.hypot(...bees)).toBeGreaterThan(Math.hypot(...leaves))
    expect(getFireworkLateralAcceleration('darting-stars', 0.4, 3)).not.toEqual([0, 0])
    expect(Math.hypot(...getFireworkLateralAcceleration('chrysanthemum', 0.4, 3))).toBeGreaterThan(Math.hypot(...getFireworkLateralAcceleration('peony', 0.4, 3)))
  })

  it('keeps long-burning tails subtly irregular without replacing strobe behavior', () => {
    expect(getFireworkBurnFlicker('willow', 0.3, 4)).toBeGreaterThanOrEqual(0.88)
    expect(getFireworkBurnFlicker('willow', 0.3, 4)).toBeLessThanOrEqual(1)
    expect(getFireworkBurnFlicker('peony', 0.3, 4)).toBe(1)
  })
})


import { getFireworkTrailProfile } from './firework-visuals'

describe('pattern-aware trail profile', () => {
  it('keeps the trail brightest near the burning star and fades toward its end', () => {
    const near = getFireworkTrailProfile('peony', 0, 10, 1)
    const far = getFireworkTrailProfile('peony', 9, 10, 1)
    expect(near).toBeGreaterThan(far)
    expect(far).toBeGreaterThan(0)
  })

  it('preserves longer, softer tails for willow and kamuro', () => {
    const willowTail = getFireworkTrailProfile('willow', 8, 10, 0.65)
    const beeTail = getFireworkTrailProfile('bees', 8, 10, 0.65)
    expect(willowTail).toBeGreaterThan(beeTail)
  })

  it('fades the trail as the star burns out and clamps invalid inputs', () => {
    expect(getFireworkTrailProfile('peony', 2, 10, 0)).toBeLessThan(getFireworkTrailProfile('peony', 2, 10, 1))
    expect(getFireworkTrailProfile('peony', -5, 10, 2)).toBe(1)
    expect(getFireworkTrailProfile('peony', 0, 0, Number.NaN)).toBeCloseTo(0.28)
  })
})


describe('camera-facing firework ribbon width', () => {
  it('keeps long-burning tails broader than fast crackling stars', async () => {
    const { getFireworkTrailWidth } = await import('./firework-visuals')
    expect(getFireworkTrailWidth('willow', 0, 9, 1)).toBeGreaterThan(getFireworkTrailWidth('crackle', 0, 9, 1))
  })
  it('tapers toward the old end and clamps invalid values', async () => {
    const { getFireworkTrailWidth } = await import('./firework-visuals')
    expect(getFireworkTrailWidth('peony', 0, 9, 1)).toBeGreaterThan(getFireworkTrailWidth('peony', 8, 9, 1))
    expect(getFireworkTrailWidth('peony', -1, 0, Number.NaN)).toBeGreaterThan(0)
    expect(getFireworkTrailWidth('peony', 0, 1, 99)).toBeLessThanOrEqual(0.22)
  })
})


describe('stable firework ribbon orientation', () => {
  it('keeps the ribbon perpendicular when the camera direction is parallel to motion', async () => {
    const { getFireworkTrailSide } = await import('./firework-visuals')
    const side = getFireworkTrailSide([1, 0, 0], [1, 0, 0])
    expect(Math.hypot(...side)).toBeCloseTo(1)
    expect(side[0]).toBeCloseTo(0)
  })
  it('returns finite perpendicular orientation for vertical and invalid inputs', async () => {
    const { getFireworkTrailSide } = await import('./firework-visuals')
    const side = getFireworkTrailSide([0, 1, 0], [0, 1, 0])
    expect(side.every(Number.isFinite)).toBe(true)
    expect(Math.hypot(...side)).toBeCloseTo(1)
    expect(getFireworkTrailSide([Number.NaN, 0, 0], [0, 0, 0])).toEqual([1, 0, 0])
  })
})


import { getFireworkDirection } from './firework-visuals'

describe('even spherical shell distribution', () => {
  it('keeps peony and chrysanthemum star directions evenly spread over the sphere', () => {
    for (const pattern of ['peony', 'chrysanthemum'] as const) {
      const samples = Array.from({ length: 96 }, (_, index) =>
        getFireworkDirection(pattern, index, 96, 0.37, 0.61).direction,
      )
      const ys = samples.map(direction => direction[1])
      expect(Math.min(...ys)).toBeLessThan(-0.95)
      expect(Math.max(...ys)).toBeGreaterThan(0.95)
      expect(new Set(ys.map(value => value.toFixed(5))).size).toBe(96)
      for (const direction of samples) {
        expect(Math.hypot(...direction)).toBeCloseTo(1, 6)
      }
    }
  })

  it('retains small deterministic variation without random clumping', () => {
    const first = getFireworkDirection('peony', 12, 64, 0.2, 0.4)
    const repeated = getFireworkDirection('peony', 12, 64, 0.2, 0.4)
    expect(first).toEqual(repeated)
    expect(first.direction).not.toEqual(getFireworkDirection('peony', 13, 64, 0.2, 0.4).direction)
  })
})


describe('pattern-specific secondary split rules', () => {
  it('splits crossette parent stars once, only after they have burned down', async () => {
    const { shouldTriggerParticleSplit } = await import('./firework-visuals')
    expect(shouldTriggerParticleSplit('crossette', 0, false, 0.5)).toBe(true)
    expect(shouldTriggerParticleSplit('crossette', 0, false, 0.8)).toBe(false)
    expect(shouldTriggerParticleSplit('crossette', 0, true, 0.2)).toBe(false)
    expect(shouldTriggerParticleSplit('crossette', 1, false, 0.2)).toBe(false)
  })

  it('does not accidentally split peony, crackle, or multi-break particles individually', async () => {
    const { shouldTriggerParticleSplit } = await import('./firework-visuals')
    for (const pattern of ['peony', 'crackle', 'multi-break'] as const) {
      expect(shouldTriggerParticleSplit(pattern, 0, false, 0.2)).toBe(false)
    }
  })
})

describe('double-ring, pistil, and glitter presets', () => {
  it('forms two concentric planar rings for double-ring', () => {
    const count = 100
    const inner = getFireworkDirection('double-ring', 0, count, 0.5, 0.5)
    const outer = getFireworkDirection('double-ring', 40, count, 0.5, 0.5)
    expect(inner.speedScale).toBe(0.56)
    expect(outer.speedScale).toBe(1)
    expect(Math.abs(inner.direction[2])).toBeLessThanOrEqual(0.05)
    expect(Math.abs(outer.direction[2])).toBeLessThanOrEqual(0.05)
    expect(Math.hypot(...inner.direction)).toBeCloseTo(1, 6)
    expect(Math.hypot(...outer.direction)).toBeCloseTo(1, 6)
  })

  it('keeps a single ring in the camera-facing XY plane', () => {
    const samples = Array.from({ length: 64 }, (_, index) =>
      getFireworkDirection('ring', index, 64, index / 64, 0.5).direction,
    )
    expect(samples.every(direction => Math.abs(direction[2]) <= 0.015)).toBe(true)
    expect(Math.min(...samples.map(direction => direction[0]))).toBeLessThan(-0.95)
    expect(Math.max(...samples.map(direction => direction[0]))).toBeGreaterThan(0.95)
    expect(Math.min(...samples.map(direction => direction[1]))).toBeLessThan(-0.95)
    expect(Math.max(...samples.map(direction => direction[1]))).toBeGreaterThan(0.95)
  })

  it('separates a tight spherical pistil core from the outer shell', () => {
    const count = 100
    const coreSamples = Array.from({ length: 30 }, (_, index) =>
      getFireworkDirection('pistil', index, count, 0.37, 0.61),
    )
    const outerSamples = Array.from({ length: 70 }, (_, index) =>
      getFireworkDirection('pistil', index + 30, count, 0.37, 0.61),
    )
    expect(coreSamples.every(sample => sample.speedScale === 0.42)).toBe(true)
    expect(outerSamples.every(sample => sample.speedScale === 1)).toBe(true)
    expect(Math.min(...coreSamples.map(sample => sample.direction[1]))).toBeLessThan(-0.9)
    expect(Math.max(...coreSamples.map(sample => sample.direction[1]))).toBeGreaterThan(0.9)
    expect(Math.min(...outerSamples.map(sample => sample.direction[1]))).toBeLessThan(-0.95)
    expect(Math.max(...outerSamples.map(sample => sample.direction[1]))).toBeGreaterThan(0.95)
  })

  it('gives glitter an even shell distribution and bounded shimmer flicker', () => {
    const samples = Array.from({ length: 64 }, (_, index) =>
      getFireworkDirection('glitter', index, 64, 0.5, 0.5),
    )
    expect(new Set(samples.map(sample => sample.direction[1].toFixed(5))).size).toBe(64)
    expect(samples.every(sample => sample.speedScale > 0.85 && sample.speedScale < 1.1)).toBe(true)
    const flickers = Array.from({ length: 20 }, (_, step) => getFireworkBurnFlicker('glitter', step * 0.03, 5))
    expect(Math.min(...flickers)).toBeGreaterThanOrEqual(0.42)
    expect(Math.max(...flickers)).toBeLessThanOrEqual(1)
    expect(new Set(flickers.map(value => value.toFixed(3))).size).toBeGreaterThan(3)
  })
})


describe('多段礼花分层偏移', () => {
  it('第二次爆发位于主爆点下方，并保留有限的横向错位', () => {
    const offset = getMultiBreakSecondaryOffset(0.5, 0.5, 0.5)
    expect(offset[1]).toBe(-1.35)
    expect(Math.abs(offset[0])).toBeLessThanOrEqual(0.45)
    expect(Math.abs(offset[2])).toBeLessThanOrEqual(0.45)
  })

  it('异常随机输入不会产生非有限坐标', () => {
    expect(getMultiBreakSecondaryOffset(Number.NaN, Infinity, -Infinity)).toEqual([0, -1.35, 0])
  })
})


describe('烟花品种空气阻力分化', () => {
  it('冠菊、柳弹和马尾比高速蜂群具有更强阻尼', () => {
    expect(getFireworkAirResistanceScale('kamuro')).toBeGreaterThan(getFireworkAirResistanceScale('bees'))
    expect(getFireworkAirResistanceScale('willow')).toBeGreaterThan(getFireworkAirResistanceScale('darting-stars'))
    expect(getFireworkAirResistanceScale('horsetail')).toBeGreaterThan(0)
  })

  it('普通牡丹保持基准阻尼', () => {
    expect(getFireworkAirResistanceScale('peony')).toBe(1)
  })
})


describe('粒子燃烧色温与末段闪烁', () => {
  it('从白热核心过渡到主色，再进入暗红余烬', async () => {
    const { getFireworkThermalMix } = await import('./firework-visuals')
    const early = getFireworkThermalMix(0, 3)
    const middle = getFireworkThermalMix(1.2, 3)
    const ember = getFireworkThermalMix(2.85, 3)
    expect(early.whiteCore).toBeGreaterThan(0.6)
    expect(middle.whiteCore).toBeLessThan(early.whiteCore)
    expect(middle.ember).toBe(0)
    expect(ember.ember).toBeGreaterThan(0.7)
    expect(getFireworkThermalMix(Number.NaN, 0)).toEqual({ whiteCore: 0.68, ember: 0 })
  })
  it('主燃烧阶段稳定，燃料末段出现可复现的随机感闪烁', async () => {
    const { getFireworkEndFlicker } = await import('./firework-visuals')
    expect(getFireworkEndFlicker('peony', 1, 3, 7)).toBe(1)
    const a = getFireworkEndFlicker('peony', 2.8, 3, 7)
    expect(a).toBe(getFireworkEndFlicker('peony', 2.8, 3, 7))
    expect(a).toBeGreaterThanOrEqual(0.24)
    expect(a).toBeLessThan(1)
  })
  it('不同品种的初速度离散范围不同且输入异常安全', async () => {
    const { getFireworkVelocityVariation } = await import('./firework-visuals')
    const values = Array.from({ length: 20 }, (_, i) => getFireworkVelocityVariation('bees', i / 19, (i * 7 % 20) / 19))
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0.72)
    expect(Math.max(...values)).toBeLessThanOrEqual(1.28)
    expect(new Set(values).size).toBeGreaterThan(10)
    expect(getFireworkVelocityVariation('peony', Number.NaN, Infinity)).toBeGreaterThanOrEqual(0.72)
    expect(getFireworkVelocityVariation('peony', Number.NaN, Infinity)).toBeLessThanOrEqual(1.28)
  })
})


describe('HDR 与稳定闪烁安全边界', () => {
  it('将所有非有限或过高 RGB 通道限制在安全 HDR 范围', async () => {
    const { clampFireworkHdrChannel } = await import('./firework-visuals')
    expect(clampFireworkHdrChannel(9)).toBe(1.8)
    expect(clampFireworkHdrChannel(-2)).toBe(0)
    expect(clampFireworkHdrChannel(Number.NaN)).toBe(0)
    expect(clampFireworkHdrChannel(Infinity)).toBe(0)
    expect(clampFireworkHdrChannel(1.4, 1.5)).toBe(1.4)
  })
  it('稳定闪烁由时间和粒子索引确定且不会越界', async () => {
    const { getFireworkStableFlicker } = await import('./firework-visuals')
    const value = getFireworkStableFlicker(2.4, 17)
    expect(value).toBe(getFireworkStableFlicker(2.4, 17))
    expect(value).toBeGreaterThanOrEqual(0.5)
    expect(value).toBeLessThanOrEqual(1)
    expect(getFireworkStableFlicker(Number.NaN, Infinity)).toBe(0.75)
  })
})


describe('hot-path scratch outputs', () => {
  it('reuses caller-owned lateral acceleration storage', () => {
    const scratch: [number, number] = [0, 0]
    const result = getFireworkLateralAcceleration('peony', 1, 3, scratch)
    expect(result).toBe(scratch)
    expect(result.every(Number.isFinite)).toBe(true)
  })
  it('reuses caller-owned thermal mix storage', () => {
    const scratch = { whiteCore: 0, ember: 0 }
    const result = getFireworkThermalMix(2, 3, scratch)
    expect(result).toBe(scratch)
    expect(result.whiteCore).toBeGreaterThanOrEqual(0)
    expect(result.ember).toBeGreaterThanOrEqual(0)
  })
})
