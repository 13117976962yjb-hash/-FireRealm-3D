import { describe, expect, it } from 'vitest'
import { addSkyFlash, decaySkyFlash } from './sky-flash'

describe('天空闪光', () => {
  it('连续爆开叠加但不超过上限', () => {
    expect(addSkyFlash(0)).toBeCloseTo(0.55)
    expect(addSkyFlash(0.9)).toBe(1)
  })

  it('随时间衰减到零，异常输入安全', () => {
    expect(decaySkyFlash(1, 0.7)).toBeCloseTo(Math.exp(-1))
    expect(decaySkyFlash(1, 10)).toBe(0)
    expect(decaySkyFlash(Number.NaN, 0.1)).toBe(0)
  })
})
