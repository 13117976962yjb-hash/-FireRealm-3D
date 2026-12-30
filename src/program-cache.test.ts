import { describe, expect, it } from 'vitest'
import { pinPrograms } from './program-cache'

describe('着色器常驻', () => {
  it('每个程序只多记一次引用', () => {
    const programs = [{ usedTimes: 1 }, { usedTimes: 2 }]
    const pinned = new WeakSet<object>()
    expect(pinPrograms(programs, pinned)).toBe(2)
    expect(pinPrograms(programs, pinned)).toBe(0)
    expect(programs.map(program => program.usedTimes)).toEqual([2, 3])
  })

  it('还没有程序时什么也不做', () => {
    expect(pinPrograms(null, new WeakSet())).toBe(0)
  })
})
