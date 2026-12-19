import { describe, expect, it } from 'vitest'
import { AI_FIREWORK_PRODUCTION_BRIEFS, FIREWORK_MEDIA_ASSETS, FIREWORK_MEDIA_CATEGORIES, getFireworkMediaAsset, getFireworkMediaStatusCounts } from './firework-media'

describe('真实烟花媒体目录', () => {
  it('提供跨品类目录，不把程序化预设冒充真实媒体', () => {
    expect(FIREWORK_MEDIA_CATEGORIES.length).toBeGreaterThanOrEqual(10)
    expect(new Set(FIREWORK_MEDIA_CATEGORIES.map(category => category.id)).size).toBe(FIREWORK_MEDIA_CATEGORIES.length)
  })

  it('候选视频必须保留来源、创作者、规格与未核验状态', () => {
    expect(FIREWORK_MEDIA_ASSETS.length).toBeGreaterThanOrEqual(9)
    expect(new Set(FIREWORK_MEDIA_ASSETS.map(asset => asset.id)).size).toBe(FIREWORK_MEDIA_ASSETS.length)
    for (const asset of FIREWORK_MEDIA_ASSETS) {
      expect(['real-footage', 'real-alpha-element']).toContain(asset.footageType)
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
    expect(getFireworkMediaStatusCounts()).toEqual({ planned: 0, 'candidate-review': 9, 'awaiting-license': 0, ready: 0 })
  })
})


describe('AI写实烟花逐品种生成规格', () => {
  it('为不同烟花类型提供不同运动特征，而不是仅更换颜色', () => {
    expect(AI_FIREWORK_PRODUCTION_BRIEFS.length).toBeGreaterThanOrEqual(8)
    const signatures = AI_FIREWORK_PRODUCTION_BRIEFS.map(item => item.motionSignature.join('|'))
    expect(new Set(signatures).size).toBe(signatures.length)
    for (const item of AI_FIREWORK_PRODUCTION_BRIEFS) {
      expect(item.generationPrompt).toContain('4K')
      expect(item.motionSignature.length).toBeGreaterThanOrEqual(3)
    }
  })
})
