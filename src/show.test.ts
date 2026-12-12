import { describe, expect, it } from 'vitest'
import { getShowPlan, SHOW_PLANS, validateShowPlans } from './show'

describe('组合烟花编排', () => {
  it('包含扇形、V形、交叉和多层尾声四种编排', () => {
    expect(SHOW_PLANS.map(plan => plan.id)).toEqual(['fan', 'v-shape', 'cross', 'finale'])
  })

  it('所有编排时间、预设引用和单组发射预算均有效', () => {
    expect(validateShowPlans()).toEqual([])
  })

  it('每个编排至少包含一组可执行发射 Cue', () => {
    for (const plan of SHOW_PLANS) {
      expect(plan.cues.length).toBeGreaterThan(0)
      expect(plan.cues.every(cue => cue.launches.length > 0)).toBe(true)
    }
  })

  it('未知编排安全回退到扇形齐射', () => {
    expect(getShowPlan('unknown').id).toBe('fan')
  })

  it('多层尾声按时间分层并控制单组规模', () => {
    const finale = getShowPlan('finale')
    expect(finale.cues.map(cue => cue.at)).toEqual([0, 1.25, 2.65])
    expect(Math.max(...finale.cues.map(cue => cue.launches.length))).toBeLessThanOrEqual(12)
  })
})
