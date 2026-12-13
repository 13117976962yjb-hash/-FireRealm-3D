import { describe, expect, it } from 'vitest'
import { resamplePolyline, resampleStrokes } from './drawing'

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
