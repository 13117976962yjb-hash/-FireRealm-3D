import { describe, expect, it } from 'vitest'
import { getSmokeFlashLight, getSmokeSelfLight } from './smoke-light'

describe('烟雾照明', () => {
  it('自身火光从最亮逐渐熄灭', () => {
    expect(getSmokeSelfLight(0)).toBe(1)
    expect(getSmokeSelfLight(1)).toBeLessThan(getSmokeSelfLight(0.2))
    expect(getSmokeSelfLight(5)).toBeLessThan(0.01)
  })

  it('照亮旧烟雾随距离衰减并有范围上限', () => {
    expect(getSmokeFlashLight(0)).toBe(1)
    expect(getSmokeFlashLight(5)).toBeGreaterThan(getSmokeFlashLight(15))
    expect(getSmokeFlashLight(30)).toBe(0)
    expect(getSmokeFlashLight(Number.NaN)).toBe(0)
  })
})
