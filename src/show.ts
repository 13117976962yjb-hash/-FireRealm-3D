export type ShowMode = 'fan' | 'v-shape' | 'cross' | 'finale'

export type ShowLaunch = {
  x: number
  z: number
  vx: number
  vz: number
  presetId: string
}

export type ShowCue = {
  at: number
  launches: ShowLaunch[]
}

export type ShowPlan = {
  id: ShowMode
  name: string
  description: string
  duration: number
  cues: ShowCue[]
}

const fan = (presetId: string, count: number, spread: number, speed: number): ShowLaunch[] =>
  Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0 : i / (count - 1) * 2 - 1
    return { x: t * spread, z: -10, vx: t * speed, vz: 0, presetId }
  })

const vShape = (presetId: string): ShowLaunch[] => [
  { x: -9, z: -10, vx: 3.8, vz: 0, presetId },
  { x: -5, z: -10, vx: 1.8, vz: 0, presetId },
  { x: 5, z: -10, vx: -1.8, vz: 0, presetId },
  { x: 9, z: -10, vx: -3.8, vz: 0, presetId },
]

const cross = (presetId: string): ShowLaunch[] => [
  { x: -10, z: -10, vx: 4.2, vz: 0, presetId },
  { x: -6, z: -10, vx: 2.6, vz: 0, presetId },
  { x: 10, z: -10, vx: -4.2, vz: 0, presetId },
  { x: 6, z: -10, vx: -2.6, vz: 0, presetId },
]

export const SHOW_PLANS: ShowPlan[] = [
  { id: 'fan', name: '扇形齐射', description: '多枚火箭从不同位置向外展开，形成扇面绽放。', duration: 2.4, cues: [{ at: 0, launches: fan('rocket-peony', 5, 8, 2.1) }, { at: 0.72, launches: fan('rocket-willow', 3, 6, 1.5) }] },
  { id: 'v-shape', name: 'V形齐射', description: '左右对称的火箭沿两翼向上展开。', duration: 2.1, cues: [{ at: 0, launches: vShape('rocket-peony') }, { at: 0.8, launches: [{ x: -7, z: -10, vx: 2.7, vz: 0, presetId: 'rocket-willow' }, { x: 7, z: -10, vx: -2.7, vz: 0, presetId: 'rocket-willow' }] }] },
  { id: 'cross', name: '交叉发射', description: '两侧火箭向中心交汇，交错形成空中花束。', duration: 2.2, cues: [{ at: 0, launches: cross('rocket-peony') }, { at: 0.65, launches: [{ x: -8, z: -10, vx: 3.4, vz: 0, presetId: 'rocket-willow' }, { x: 8, z: -10, vx: -3.4, vz: 0, presetId: 'rocket-willow' }] }] },
  { id: 'finale', name: '多层尾声', description: '先以低密度暖色开场，再逐层叠加柳枝、牡丹与密集齐射。', duration: 4.8, cues: [
    { at: 0, launches: fan('rocket-willow', 2, 5, 1.2) },
    { at: 1.25, launches: fan('rocket-peony', 4, 8, 2) },
    { at: 2.65, launches: [...fan('rocket-peony', 4, 10, 2.4), ...fan('rocket-willow', 2, 6, 1.6)] },
  ] },
]

const validPresetIds = new Set(['rocket-peony', 'rocket-willow'])

export function getShowPlan(id: string): ShowPlan {
  return SHOW_PLANS.find(plan => plan.id === id) ?? SHOW_PLANS[0]
}

export function validateShowPlans(): string[] {
  const errors: string[] = []
  const ids = new Set<string>()
  for (const plan of SHOW_PLANS) {
    if (ids.has(plan.id)) errors.push(`重复编排 ID：${plan.id}`)
    ids.add(plan.id)
    if (!Number.isFinite(plan.duration) || plan.duration <= 0) errors.push(`无效时长：${plan.id}`)
    let previous = -1
    let totalLaunches = 0
    for (const cue of plan.cues) {
      totalLaunches += cue.launches.length
      if (!Number.isFinite(cue.at) || cue.at < 0 || cue.at < previous || cue.at > plan.duration) errors.push(`无效 Cue 时间：${plan.id}`)
      previous = cue.at
      if (cue.launches.length > 12) errors.push(`单组发射超出预算：${plan.id}`)
      for (const launch of cue.launches) {
        if (!validPresetIds.has(launch.presetId)) errors.push(`未知烟花预设：${launch.presetId}`)
        if (![launch.x, launch.z, launch.vx, launch.vz].every(Number.isFinite)) errors.push(`无效发射参数：${plan.id}`)
      }
    }
    if (totalLaunches > 12) errors.push(`整场发射超出硬上限：${plan.id}`)
  }
  return errors
}
