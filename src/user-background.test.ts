import { describe, expect, it } from 'vitest'
import { fitWithin, suggestDimming } from './user-background'

describe('用户上传背景', () => {
  it('大照片等比缩小到上限以内', () => {
    expect(fitWithin(8000, 6000)).toEqual([2048, 1536])
    expect(fitWithin(3000, 6000)).toEqual([1024, 2048])
  })

  it('亮照片压得更暗，暗照片保留细节', () => {
    expect(suggestDimming(0.05)).toBe(35)
    expect(suggestDimming(0.35)).toBeGreaterThan(65)
    expect(suggestDimming(0.9)).toBe(75)
    expect(suggestDimming(NaN)).toBe(45)
  })

  it('小照片保持原样', () => {
    expect(fitWithin(800, 600)).toEqual([800, 600])
  })
})
