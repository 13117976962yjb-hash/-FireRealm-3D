import { describe, expect, it } from 'vitest'
import { createSeededRandom } from './seeded-random'
import { createSkylineData, SKYLINE_HEIGHT, SKYLINE_WIDTH } from './skyline'

describe('城市剪影纹理', () => {
  const data = createSkylineData(createSeededRandom('test'))
  const at = (x: number, y: number, channel: number) => data[(y * SKYLINE_WIDTH + x) * 4 + channel]

  it('底部基本是楼群，顶部是天空', () => {
    let ground = 0
    let sky = 0
    for (let x = 0; x < SKYLINE_WIDTH; x++) {
      if (at(x, 0, 0) || at(x, 0, 1)) ground++
      if (at(x, SKYLINE_HEIGHT - 1, 0) || at(x, SKYLINE_HEIGHT - 1, 1)) sky++
    }
    expect(ground).toBeGreaterThan(SKYLINE_WIDTH * 0.9)
    expect(sky).toBe(0)
  })

  it('远近两层都有亮灯的窗户', () => {
    for (const channel of [2, 3]) expect(data.some((value, i) => i % 4 === channel && value > 0)).toBe(true)
  })
})
