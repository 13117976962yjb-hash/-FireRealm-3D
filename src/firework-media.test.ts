import { describe, expect, it } from 'vitest'
import { FIREWORK_MEDIA_ASSETS, FIREWORK_MEDIA_CATEGORIES, getFireworkMediaAsset, getFireworkMediaStatusCounts } from './firework-media'

describe('真实烟花媒体目录', () => {
  it('提供跨品类目录，不把程序化预设冒充真实媒体', () => {
    expect(FIREWORK_MEDIA_CATEGORIES.length).toBeGreaterThanOrEqual(10)
    expect(new Set(FIREWORK_MEDIA_CATEGORIES.map(category => category.id)).size).toBe(FIREWORK_MEDIA_CATEGORIES.length)
  })

  it('候选视频必须保留来源、创作者、规格与未核验状态', () => {
    expect(FIREWORK_MEDIA_ASSETS.length).toBeGreaterThanOrEqual(4)
    expect(new Set(FIREWORK_MEDIA_ASSETS.map(asset => asset.id)).size).toBe(FIREWORK_MEDIA_ASSETS.length)
    for (const asset of FIREWORK_MEDIA_ASSETS) {
      expect(asset.footageType).toBe('real-footage')
      expect(asset.sourceUrl.startsWith('https://')).toBe(true)
      expect(asset.creator.trim().length).toBeGreaterThan(0)
      expect(asset.resolution).toMatch(/\d+×\d+/)
      expect(asset.status).not.toBe('ready')
      expect(asset.launchSegmentVerified).toBe(false)
      expect(asset.burstSegmentVerified).toBe(false)
      expect(asset.dissipationSegmentVerified).toBe(false)
      expect(asset.synchronizedAudio).toBe(false)
    }
  })

  it('按ID查询并统计真实媒体审核状态', () => {
    expect(getFireworkMediaAsset('pexels-4133187')?.resolution).toBe('3840×2160')
    expect(getFireworkMediaAsset('not-found')).toBeUndefined()
    expect(getFireworkMediaStatusCounts()).toEqual({ planned: 0, 'candidate-review': 4, 'awaiting-license': 0, ready: 0 })
  })
})
