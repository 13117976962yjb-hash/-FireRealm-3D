import { describe, expect, it } from 'vitest'
import { getBurstFlashVisual } from './burst-flash'

describe('getBurstFlashVisual', () => {
  it('starts bright, expands, and fades to zero over its short lifetime', () => {
    const start = getBurstFlashVisual(0.02, 0.16, 2)
    const middle = getBurstFlashVisual(0.08, 0.16, 2)
    const end = getBurstFlashVisual(0.16, 0.16, 2)
    expect(start.opacity).toBeGreaterThan(0.4)
    expect(start.opacity).toBeLessThanOrEqual(0.72)
    expect(middle.scale).toBeGreaterThan(start.scale)
    expect(middle.opacity).toBeLessThan(start.opacity)
    expect(end.opacity).toBe(0)
  })

  it('guards invalid inputs and clamps extreme scales', () => {
    expect(getBurstFlashVisual(Number.NaN, Number.NaN, Number.POSITIVE_INFINITY))
      .toEqual({ scale: 0.82, opacity: 0 })
    expect(getBurstFlashVisual(1, 0.1, 100).scale).toBeLessThanOrEqual(35)
  })
})
