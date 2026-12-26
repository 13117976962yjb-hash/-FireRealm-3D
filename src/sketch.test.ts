import { describe, expect, it } from 'vitest'
import { buildSketch, getSpeedForDistance, getTravelDistance, RAINBOW } from './sketch'

describe('画烟花', () => {
  it('保留每一笔的颜色，并以图案中心为原点、向上为正', () => {
    const sketch = buildSketch([
      { color: '#ff0000', points: [[100, 100], [300, 100]] },
      { color: '#00ff00', points: [[100, 300], [300, 300]] },
    ], 100)!
    expect([sketch.centerX, sketch.centerY]).toEqual([200, 200])
    expect(sketch.stars.filter(s => s.color === '#ff0000').every(s => s.y > 0)).toBe(true)
    expect(sketch.stars.filter(s => s.color === '#00ff00').every(s => s.y < 0)).toBe(true)
    expect(sketch.stars.every(s => Math.hypot(s.x, s.y) <= 1.0001)).toBe(true)
  })

  it('彩虹笔沿笔画变色，单击成小圆圈，空白不发射', () => {
    const rainbow = buildSketch([{ color: RAINBOW, points: [[0, 0], [200, 0]] }], 60)!
    expect(new Set(rainbow.stars.map(s => s.color)).size).toBeGreaterThan(20)
    expect(buildSketch([{ color: '#fff000', points: [[50, 50]] }], 60)!.radius).toBeCloseTo(10, 0)
    expect(buildSketch([], 60)).toBeNull()
  })

  it('反推出的初速度能让星点飞到指定距离', () => {
    for (const distance of [1, 5, 12]) expect(getTravelDistance(getSpeedForDistance(distance))).toBeCloseTo(distance, 1)
  })
})
