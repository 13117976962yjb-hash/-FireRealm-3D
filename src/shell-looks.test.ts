import { describe, expect, it } from 'vitest'
import { FIREWORK_PRESETS } from './fireworks'
import { getShellLook, getStarColor } from './shell-looks'

const aerial = FIREWORK_PRESETS.filter(p => p.launchMode !== 'ground' && !['heart', 'star', 'smiley', 'salute', 'rainbow-cloud'].includes(p.pattern))

describe('烟花外观', () => {
  it('每一种会开花的烟花都有自己的外观', () => {
    for (const preset of aerial) expect(getShellLook(preset.id), preset.id).toBeDefined()
  })

  it('任意两种外观都不完全相同', () => {
    const signatures = aerial.map(p => JSON.stringify(getShellLook(p.id)))
    expect(new Set(signatures).size).toBe(aerial.length)
  })

  it('花心颜色与外层不同', () => {
    for (const preset of aerial) {
      const look = getShellLook(preset.id)!
      if (look.core) expect(look.palette, preset.id).not.toContain(look.core)
    }
  })

  it('内外层分色，组合烟花逐发换色', () => {
    const layered = getShellLook('double-peony')!
    expect(getStarColor(layered, 1, 0, 0)).not.toBe(getStarColor(layered, 0.6, 0, 0))
    const cake = getShellLook('straight-barrage')!
    expect(getStarColor(cake, 1, 0, 0)).not.toBe(getStarColor(cake, 1, 0, 1))
  })
})
