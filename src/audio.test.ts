import { describe, expect, it } from 'vitest'
import { FIREWORK_PRESETS } from './fireworks'
import { getBurstSoundFile, getRocketSoundFile, getSoundDelay, getSoundFamily, getSoundTone, SOUND_FAMILY } from './audio'

describe('真实烟花录音映射', () => {
  it('每一种烟花预设都有明确的声音分类', () => {
    const presetIds = FIREWORK_PRESETS.map(preset => preset.id).sort()
    expect(Object.keys(SOUND_FAMILY).sort()).toEqual(presetIds)
  })

  it('空中烟花使用真实爆响录音，噼啪型使用独立真实噼啪录音', () => {
    expect(getBurstSoundFile('peony')).toBe('single-firework-burst.ogg')
    expect(getBurstSoundFile('willow')).toMatch(/^display-burst-\d+\.ogg$/)
    expect(getBurstSoundFile('crackle')).toBe('750682-firework-crackle.ogg')
  })

  it('不同预设不会全部从同一条现场录音裁切开始', () => {
    const displayPresets = FIREWORK_PRESETS
      .filter(preset => getSoundFamily(preset.id) === 'display')
      .map(preset => getBurstSoundFile(preset.id, 0))
    expect(new Set(displayPresets).size).toBeGreaterThan(1)
    // Repeated launches of one preset cycle through the four available cuts.
    expect(new Set([0, 1, 2, 3].map(index => getBurstSoundFile('willow', index))).size).toBe(4)
  })

  it('同一段录音按弹型区分音调', () => {
    expect(getSoundTone('bees')).toBeGreaterThan(getSoundTone('peony'))
    expect(getSoundTone('kamuro')).toBeLessThan(getSoundTone('peony'))
  })

  it('爆炸声不随距离延迟，与开花画面同步', () => {
    expect([0, 35, 500].map(getSoundDelay)).toEqual([0, 0, 0])
  })

  it('火箭升空使用单独的真实升空录音', () => {
    expect(getRocketSoundFile()).toBe('840511-rocket-launch.ogg')
  })

  it('地面喷泉缺少匹配录音时不播放错误的空中爆炸声', () => {
    expect(getSoundFamily('ground-fountain')).toBe('silent')
    expect(getBurstSoundFile('ground-fountain')).toBeNull()
  })

  it('未知预设默认静音，不能误播通用录音', () => {
    expect(getSoundFamily('unknown-preset')).toBe('silent')
    expect(getBurstSoundFile('unknown-preset')).toBeNull()
  })
})
