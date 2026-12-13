import { describe, expect, it } from 'vitest'
import { FIREWORK_PRESETS, getFireworkPreset } from './fireworks'

describe('商业烟花效果预设目录', () => {
  it('首批目录包含 20 种有独立 ID 的预设', () => {
    expect(FIREWORK_PRESETS).toHaveLength(20)
    expect(new Set(FIREWORK_PRESETS.map(preset => preset.id)).size).toBe(20)
  })

  it('每个预设都有完整且有效的表现参数', () => {
    for (const preset of FIREWORK_PRESETS) {
      expect(preset.name.length).toBeGreaterThan(0)
      expect(preset.englishName.length).toBeGreaterThan(0)
      expect(preset.description.length).toBeGreaterThan(0)
      expect(preset.speedScale).toBeGreaterThan(0)
      expect(preset.lifeScale).toBeGreaterThan(0)
      expect(preset.trailScale).toBeGreaterThan(0)
    }
  })

  it('火箭、罗马烛光和地面喷花使用独立发射模式', () => {
    expect(getFireworkPreset('rocket-peony').launchMode).toBe('rocket')
    expect(getFireworkPreset('roman-candle').launchMode).toBe('roman-candle')
    expect(getFireworkPreset('ground-fountain').launchMode).toBe('fountain')
  })

  it('十字分裂预设会触发受控的次级星团', () => {
    expect(getFireworkPreset('crossette').split).toBe(true)
    expect(getFireworkPreset('crossette').pattern).toBe('crossette')
    expect(getFireworkPreset('crossette').description).toContain('不再递归分裂')
  })

  it('按 ID 返回对应预设', () => {
    expect(getFireworkPreset('willow').name).toBe('金柳垂枝')
  })

  it('未知 ID 安全回退到牡丹预设', () => {
    expect(getFireworkPreset('not-a-real-effect').id).toBe('peony')
  })
})
