import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { createSmokePuffs, stepSmokePuff } from './smoke'

describe('烟花烟雾扩散', () => {
  it('生成数量受限且从爆点附近开始', () => {
    const origin = new Vector3(1, 2, 3)
    const puffs = createSmokePuffs(origin, 99, () => 0.5)
    expect(puffs).toHaveLength(16)
    expect(puffs.every(puff => puff.position.distanceTo(origin) < 1)).toBe(true)
  })

  it('烟雾缓慢上升并随时间扩散', () => {
    const puff = createSmokePuffs(new Vector3(), 1, () => 0.5)[0]
    const initialY = puff.position.y
    stepSmokePuff(puff, 1 / 60)
    expect(puff.position.y).toBeGreaterThan(initialY)
    expect(puff.age).toBeCloseTo(1 / 60)
  })

  it('达到寿命后停止更新并标记为死亡', () => {
    const puff = createSmokePuffs(new Vector3(), 1, () => 0)[0]
    puff.life = 0.02
    expect(stepSmokePuff(puff, 0.04)).toBe(false)
  })

  it('无效时间不会污染烟雾状态', () => {
    const puff = createSmokePuffs(new Vector3(), 1, () => 0.5)[0]
    const before = puff.position.clone()
    stepSmokePuff(puff, Number.NaN)
    expect(puff.position.equals(before)).toBe(true)
    expect(puff.age).toBe(0)
  })
})
