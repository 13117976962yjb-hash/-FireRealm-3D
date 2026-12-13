import { describe, expect, it } from 'vitest'
import { extractImageStrokes, resamplePolyline, resampleStrokes } from './drawing'

describe('resamplePolyline', () => {
  it('returns the requested number of samples at equal path-length intervals', () => {
    const samples = resamplePolyline([[0, 0], [0.2, 0], [1, 0]], 5)
    expect(samples).toHaveLength(5)
    expect(samples.map(point => point[0])).toEqual([0, 0.25, 0.5, 0.75, 1])
  })

  it('handles empty, invalid, and single-point paths safely', () => {
    expect(resamplePolyline([], 4)).toEqual([])
    expect(resamplePolyline([[0, 0]], 3)).toEqual([[0, 0], [0, 0], [0, 0]])
    expect(resamplePolyline([[Number.NaN, 0], [1, 1]], 2)).toEqual([[1, 1], [1, 1]])
  })

  it('keeps both endpoints and does not emit non-finite coordinates', () => {
    const samples = resamplePolyline([[-1, -1], [0, 1], [1, -1]], 17)
    expect(samples[0]).toEqual([-1, -1])
    expect(samples.at(-1)).toEqual([1, -1])
    expect(samples.flat().every(Number.isFinite)).toBe(true)
  })
})


describe('resampleStrokes', () => {
  it('samples separate strokes without inserting bridge points', () => {
    const samples = resampleStrokes([[[0, 0], [1, 0]], [[10, 0], [11, 0]]], 8)
    expect(samples).toHaveLength(8)
    expect(samples.slice(0, 4).every(([x]) => x <= 1)).toBe(true)
    expect(samples.slice(4).every(([x]) => x >= 10)).toBe(true)
  })

  it('handles empty strokes and invalid coordinates', () => {
    expect(resampleStrokes([[], [[Number.NaN, 0]]], 12)).toEqual([])
    expect(resampleStrokes([[[0, 0], [1, 0]]], 0)).toEqual([])
  })

  it('preserves short strokes when the particle budget allows', () => {
    const samples = resampleStrokes([[[0, 0], [1, 0]], [[5, 5], [5, 6]]], 10)
    expect(samples[0]).toEqual([0, 0])
    expect(samples[4]).toEqual([1, 0])
    expect(samples[5]).toEqual([5, 5])
    expect(samples[9]).toEqual([5, 6])
  })
})


describe('extractImageStrokes', () => {
  it('extracts dark runs from a light background as independent strokes', () => {
    const pixels = new Uint8ClampedArray(4 * 3 * 4).fill(255)
    for (const x of [1, 2]) {
      const i = (1 * 4 + x) * 4
      pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255
    }
    const strokes = extractImageStrokes(pixels, 4, 3, { maxRows: 3 })
    expect(strokes).toHaveLength(1)
    expect(strokes[0]).toHaveLength(2)
    expect(strokes[0][0][0]).toBeLessThan(strokes[0][1][0])
  })

  it('uses alpha for transparent images and ignores transparent RGB data', () => {
    const pixels = new Uint8ClampedArray(3 * 2 * 4)
    pixels.fill(0)
    pixels[3] = 0
    const opaque = (1 * 3 + 1) * 4
    pixels[opaque] = 255; pixels[opaque + 1] = 255; pixels[opaque + 2] = 255; pixels[opaque + 3] = 255
    const strokes = extractImageStrokes(pixels, 3, 2, { maxRows: 2 })
    expect(strokes.length).toBeGreaterThan(0)
  })

  it('rejects invalid rasters and respects output limits', () => {
    expect(extractImageStrokes(new Uint8ClampedArray(2), 4, 4)).toEqual([])
    const pixels = new Uint8ClampedArray(8 * 8 * 4)
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255
    }
    expect(extractImageStrokes(pixels, 8, 8, { maxStrokes: 2, maxPoints: 4 })).toHaveLength(2)
  })
})
