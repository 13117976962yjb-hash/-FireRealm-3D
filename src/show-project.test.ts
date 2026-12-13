import { describe, expect, it } from 'vitest'
import { createSeededRandom, hashSeed } from './seeded-random'
import { createEmptyShowProject, createShowProjectFromPlan, validateShowProject } from './show-project'

describe('确定性随机数', () => {
  it('相同种子产生完全相同的序列', () => {
    const a = createSeededRandom('cloud-show-01')
    const b = createSeededRandom('cloud-show-01')
    expect(Array.from({ length: 20 }, a)).toEqual(Array.from({ length: 20 }, b))
  })

  it('不同种子产生不同序列，且输出始终位于 [0, 1)', () => {
    const a = createSeededRandom('seed-a')
    const b = createSeededRandom('seed-b')
    const values = Array.from({ length: 100 }, a)
    expect(values).not.toEqual(Array.from({ length: 100 }, b))
    expect(values.every(value => value >= 0 && value < 1)).toBe(true)
  })

  it('数字种子与其字符串形式稳定映射', () => {
    expect(hashSeed(42)).toBe(hashSeed('42'))
  })
})

describe('版本化演出项目', () => {
  it('创建的空项目符合当前 schema', () => {
    expect(validateShowProject(createEmptyShowProject())).toEqual([])
  })

  it('允许合法烟花 Cue，并拒绝未知预设', () => {
    const project = createEmptyShowProject()
    project.cues.push({
      at: 1.5,
      launches: [{ x: 0, y: 12, z: -8, vx: 0, vz: 0, presetId: 'rainbow-cloud', color: '#ff55aa', scale: 1 }],
    })
    expect(validateShowProject(project)).toEqual([])
    project.cues[0].launches[0].presetId = 'unknown-effect'
    expect(validateShowProject(project)).toContain('未知烟花预设：unknown-effect')
  })

  it('拒绝超长时长、错误帧率、倒序时间和越界分辨率', () => {
    const project = createEmptyShowProject()
    project.durationSeconds = 999
    project.fps = 24 as 30
    project.resolution.width = 9000
    project.cues = [
      { at: 3, launches: [] },
      { at: 2, launches: [] },
    ]
    const errors = validateShowProject(project)
    expect(errors).toContain('演出时长超出限制')
    expect(errors).toContain('帧率只支持 30 或 60 FPS')
    expect(errors).toContain('分辨率超出允许范围（320–3840 × 320–2160）')
    expect(errors).toContain('第 2 个 Cue 时间无效')
  })

  it('拒绝非法颜色、非有限位置和超范围规模', () => {
    const project = createEmptyShowProject()
    project.cues = [{
      at: 1,
      launches: [{ x: Number.NaN, y: 0, z: 0, vx: 0, vz: 0, presetId: 'peony', color: 'red', scale: 9 }],
    }]
    const errors = validateShowProject(project)
    expect(errors).toContain('发射位置或规模必须是有限数值')
    expect(errors).toContain('烟花颜色格式无效')
    expect(errors).toContain('烟花规模超出限制')
  })
})

describe('演出计划导出', () => {
  it('将内置计划转换为可验证的共享项目格式', () => {
    const project = createShowProjectFromPlan({
      id: 'sample',
      name: '测试齐射',
      duration: 3,
      cues: [{ at: 0.5, launches: [{ x: -4, z: -10, vx: 2.1, vz: 0, presetId: 'rocket-peony' }] }],
    }, '#67d9ff', 'fixed-seed')
    expect(validateShowProject(project)).toEqual([])
    expect(project.seed).toBe('fixed-seed')
    expect(project.cues[0].launches[0]).toMatchObject({
      x: -4, y: 8, z: -10, vx: 2.1, vz: 0, presetId: 'rocket-peony', color: '#67d9ff', scale: 1,
    })
  })
})
