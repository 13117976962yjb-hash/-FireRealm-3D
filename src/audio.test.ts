import { describe, expect, it } from 'vitest'
import { FIREWORK_PRESETS } from './fireworks'
import { getSoundFamily, SOUND_FAMILY } from './audio'

describe('真实烟花音效映射', () => {
  it('每一种烟花预设都有明确的音效分类', () => {
    const presetIds = FIREWORK_PRESETS.map(preset => preset.id).sort()
    const mappedIds = Object.keys(SOUND_FAMILY).sort()
    expect(mappedIds).toEqual(presetIds)
  })

  it('只使用已定义的真实录音类别', () => {
    for (const family of Object.values(SOUND_FAMILY)) {
      expect(['single', 'display', 'silent']).toContain(family)
    }
  })

  it('地面喷泉在缺少真实喷射录音时保持静音', () => {
    expect(getSoundFamily('ground-fountain')).toBe('silent')
  })

  it('未知预设安全回退到通用单次烟花录音', () => {
    expect(getSoundFamily('unknown-preset')).toBe('single')
  })
})
