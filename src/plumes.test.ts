import { describe, expect, it } from 'vitest'
import { createPlumes, getPlumePoint, PLUME_COLORS } from './plumes'
import { createSeededRandom } from './seeded-random'

describe('彩云烟花', () => {
  it('生成指定数量、颜色有效的烟束，并横向铺开', () => {
    const plumes = createPlumes([0, 17, -12], 90, 30, createSeededRandom(7))
    expect(plumes).toHaveLength(90)
    expect(plumes.every(p => p.color >= 0 && p.color < PLUME_COLORS.length)).toBe(true)
    const xs = plumes.map(p => p.x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(20)
  })

  it('轨迹从中心出发，之后缓缓下沉', () => {
    const [plume] = createPlumes([1, 17, -12], 1, 10, createSeededRandom(3))
    expect(getPlumePoint(plume, 0)).toEqual([plume.x, plume.y, plume.z])
    expect(getPlumePoint(plume, 8)[1]).toBeLessThan(getPlumePoint(plume, 6)[1])
  })
})
