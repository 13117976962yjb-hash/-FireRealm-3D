import { FIREWORK_PRESETS } from './fireworks'

export const SHOW_PROJECT_SCHEMA_VERSION = 1 as const
export const MAX_PROJECT_DURATION_SECONDS = 300
export const MAX_PROJECT_CUES = 500
export const MAX_PROJECT_LAUNCHES = 2000

export type ShowProjectLaunch = {
  x: number
  y: number
  z: number
  vx: number
  vz: number
  presetId: string
  color: string
  scale: number
}

export type ShowProjectCue = {
  at: number
  launches: ShowProjectLaunch[]
}

export type ShowProject = {
  schemaVersion: typeof SHOW_PROJECT_SCHEMA_VERSION
  id: string
  title: string
  seed: string
  durationSeconds: number
  fps: 30 | 60
  resolution: { width: number; height: number }
  cues: ShowProjectCue[]
}

const presetIds = new Set(FIREWORK_PRESETS.map(preset => preset.id))
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

export function validateShowProject(value: unknown): string[] {
  const errors: string[] = []
  if (!value || typeof value !== 'object' || Array.isArray(value)) return ['项目必须是对象']
  const project = value as Record<string, unknown>
  if (project.schemaVersion !== SHOW_PROJECT_SCHEMA_VERSION) errors.push('不支持的项目版本')
  if (typeof project.id !== 'string' || project.id.length < 1 || project.id.length > 80) errors.push('项目 ID 无效')
  if (typeof project.title !== 'string' || project.title.length < 1 || project.title.length > 120) errors.push('项目标题无效')
  if (typeof project.seed !== 'string' || project.seed.length < 1 || project.seed.length > 128) errors.push('随机种子无效')
  if (!finite(project.durationSeconds) || project.durationSeconds <= 0 || project.durationSeconds > MAX_PROJECT_DURATION_SECONDS) errors.push('演出时长超出限制')
  if (project.fps !== 30 && project.fps !== 60) errors.push('帧率只支持 30 或 60 FPS')

  const resolution = project.resolution
  if (!resolution || typeof resolution !== 'object' || Array.isArray(resolution)) {
    errors.push('分辨率参数无效')
  } else {
    const size = resolution as Record<string, unknown>
    if (!finite(size.width) || !finite(size.height) || size.width < 320 || size.height < 320 || size.width > 3840 || size.height > 2160) {
      errors.push('分辨率超出允许范围（320–3840 × 320–2160）')
    }
  }

  if (!Array.isArray(project.cues) || project.cues.length > MAX_PROJECT_CUES) {
    errors.push('Cue 数量无效或超出上限')
    return errors
  }

  let previousAt = -1
  let totalLaunches = 0
  for (const [cueIndex, rawCue] of project.cues.entries()) {
    if (!rawCue || typeof rawCue !== 'object' || Array.isArray(rawCue)) {
      errors.push(`第 ${cueIndex + 1} 个 Cue 格式无效`)
      continue
    }
    const cue = rawCue as Record<string, unknown>
    if (!finite(cue.at) || cue.at < 0 || cue.at > (finite(project.durationSeconds) ? project.durationSeconds : MAX_PROJECT_DURATION_SECONDS) || cue.at < previousAt) {
      errors.push(`第 ${cueIndex + 1} 个 Cue 时间无效`)
    } else previousAt = cue.at
    if (!Array.isArray(cue.launches)) {
      errors.push(`第 ${cueIndex + 1} 个 Cue 缺少发射列表`)
      continue
    }
    totalLaunches += cue.launches.length
    for (const [launchIndex, rawLaunch] of cue.launches.entries()) {
      if (!rawLaunch || typeof rawLaunch !== 'object' || Array.isArray(rawLaunch)) {
        errors.push(`第 ${cueIndex + 1} 组第 ${launchIndex + 1} 个发射参数无效`)
        continue
      }
      const launch = rawLaunch as Record<string, unknown>
      if (![launch.x, launch.y, launch.z, launch.vx, launch.vz, launch.scale].every(finite)) errors.push('发射位置或规模必须是有限数值')
      if (typeof launch.presetId !== 'string' || !presetIds.has(launch.presetId)) errors.push(`未知烟花预设：${String(launch.presetId)}`)
      if (typeof launch.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(launch.color)) errors.push('烟花颜色格式无效')
      if (finite(launch.scale) && (launch.scale < 0.1 || launch.scale > 5)) errors.push('烟花规模超出限制')
    }
  }
  if (totalLaunches > MAX_PROJECT_LAUNCHES) errors.push('总发射数量超出上限')
  return errors
}

export function createEmptyShowProject(seed = 'fire-realm-demo'): ShowProject {
  return {
    schemaVersion: SHOW_PROJECT_SCHEMA_VERSION,
    id: 'new-show',
    title: '未命名烟花演出',
    seed,
    durationSeconds: 15,
    fps: 30,
    resolution: { width: 1920, height: 1080 },
    cues: [],
  }
}

export type SerializableShowPlan = {
  id: string
  name: string
  duration: number
  cues: Array<{ at: number; launches: Array<{ x: number; z: number; vx: number; vz: number; presetId: string }> }>
}

export function createShowProjectFromPlan(
  plan: SerializableShowPlan,
  color = '#ffbd65',
  seed = `fire-realm:${plan.id}:v1`,
): ShowProject {
  return {
    schemaVersion: SHOW_PROJECT_SCHEMA_VERSION,
    id: plan.id,
    title: plan.name,
    seed,
    durationSeconds: Math.max(0.1, plan.duration),
    fps: 30,
    resolution: { width: 1920, height: 1080 },
    cues: plan.cues.map(cue => ({
      at: cue.at,
      launches: cue.launches.map(launch => ({
        x: launch.x,
        y: 8,
        z: launch.z,
        vx: launch.vx,
        vz: launch.vz,
        presetId: launch.presetId,
        color,
        scale: 1,
      })),
    })),
  }
}
