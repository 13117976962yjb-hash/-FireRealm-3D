import { afterEach, describe, expect, it } from 'vitest'
import { fireworkAudio } from './sound'

afterEach(() => fireworkAudio.setEnabled(true))

describe('烟花音效开关', () => {
  it('默认启用声音', () => {
    expect(fireworkAudio.isEnabled()).toBe(true)
  })

  it('可以关闭并重新启用声音', () => {
    fireworkAudio.setEnabled(false)
    expect(fireworkAudio.isEnabled()).toBe(false)
    fireworkAudio.setEnabled(true)
    expect(fireworkAudio.isEnabled()).toBe(true)
  })
})
