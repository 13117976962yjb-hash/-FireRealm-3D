import { describe, expect, it } from 'vitest'
import { FIREWORK_PRESETS, getCakeShots, getFireworkPreset } from './fireworks'
import { getFireworkBurstParticleCount, getFireworkDirection, getFireworkParticleLifetime, getFireworkTrailSampleInterval, getRainbowCloudColor, getFireworkStarSizeScale, getFireworkTrailIntensity, getFireworkGravityScale } from './firework-visuals'

describe('商业烟花效果预设目录', () => {
  it('目录包含 48 种有独立 ID 的预设', () => {
    expect(FIREWORK_PRESETS).toHaveLength(48)
    expect(new Set(FIREWORK_PRESETS.map(preset => preset.id)).size).toBe(48)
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
    expect(getFireworkPreset('palm').launchMode).toBe('rocket')
    expect(getFireworkPreset('roman-candle').launchMode).toBe('roman-candle')
    expect(getFireworkPreset('ground-fountain').launchMode).toBe('fountain')
  })

  it('十字分裂预设会触发受控的次级星团', () => {
    expect(getFireworkPreset('crossette').split).toBe(true)
    expect(getFireworkPreset('crossette').pattern).toBe('crossette')
    expect(getFireworkPreset('crossette').description).toContain('不再递归分裂')
  })

  it('金色锦冠拥有独立于柳枝的形态类型', () => {
    expect(getFireworkPreset('golden-brocade').pattern).toBe('brocade')
    expect(getFireworkPreset('willow').pattern).toBe('willow')
    const brocade = getFireworkDirection('brocade', 0, 100, 0.3, 0.8)
    const willow = getFireworkDirection('willow', 0, 100, 0.3, 0.8)
    expect(brocade.direction[1]).toBeGreaterThan(willow.direction[1])
  })

  it('补齐原版核心花型：冠菊、落叶、蜂群和飞游星各自使用独立动力学类型', () => {
    expect(getFireworkPreset('kamuro').pattern).toBe('kamuro')
    expect(getFireworkPreset('falling-leaves').pattern).toBe('falling-leaves')
    expect(getFireworkPreset('bees').pattern).toBe('bees')
    expect(getFireworkPreset('darting-stars').pattern).toBe('darting-stars')
    expect(getFireworkPreset('chrysanthemum').pattern).toBe('chrysanthemum')
  })

  it('按 ID 返回对应预设', () => {
    expect(getFireworkPreset('willow').name).toBe('金柳垂枝')
  })

  it('未知 ID 安全回退到牡丹预设', () => {
    expect(getFireworkPreset('not-a-real-effect').id).toBe('peony')
  })
})



describe('烟花形态方向采样', () => {
  it('噼啪爆裂的次级火星寿命明显短于长尾烟花', () => {
    const crackle = getFireworkParticleLifetime('crackle', 1, 0.5, 1)
    const crossette = getFireworkParticleLifetime('crossette', 1, 0.5, 1)
    const willow = getFireworkParticleLifetime('willow', 0, 0.5, 1.9)
    expect(crackle).toBeLessThan(0.3)
    expect(crackle).toBeLessThan(crossette)
    expect(willow).toBeGreaterThan(4.5)
  })

  it('柳枝、锦冠和噼啪效果使用不同的尾迹采样节奏', () => {
    expect(getFireworkTrailSampleInterval('willow')).toBe(0.055)
    expect(getFireworkTrailSampleInterval('brocade')).toBe(0.055)
    expect(getFireworkTrailSampleInterval('crackle')).toBe(0.025)
  })

  it('十字分裂只使用少量母星，再让每颗母星触发子星分裂', () => {
    expect(getFireworkBurstParticleCount('crossette', 'crossette', 145)).toBe(12)
  })

  it('棕榈与大丽花使用更稀疏的星体数量，避免误用牡丹密度', () => {
    expect(getFireworkBurstParticleCount('palm', 'palm', 145)).toBe(17)
    expect(getFireworkBurstParticleCount('dahlia', 'peony', 145)).toBe(80)
    expect(getFireworkBurstParticleCount('peony', 'peony', 145)).toBe(145)
  })

  it('次级爆裂有独立粒子预算，异常预算不会创建粒子', () => {
    expect(getFireworkBurstParticleCount('crossette', 'crossette', 145, 1)).toBe(18)
    expect(getFireworkBurstParticleCount('palm', 'palm', Number.NaN)).toBe(0)
  })

  it('环形星体集中在面向默认相机的 XY 平面，中心保持空白', () => {
    const samples = Array.from({ length: 64 }, (_, index) =>
      getFireworkDirection('ring', index, 64, index / 64, 0.5),
    )
    for (const sample of samples) {
      expect(Math.abs(sample.direction[2])).toBeLessThanOrEqual(0.02)
      expect(Math.hypot(...sample.direction)).toBeCloseTo(1, 10)
      expect(Math.hypot(sample.direction[0], sample.direction[1])).toBeGreaterThan(0.99)
    }
  })

  it('棕榈由七条较粗主枝构成，而不是均匀球形星点', () => {
    const first = getFireworkDirection('palm', 0, 70, 0.2, 0.5)
    const sameBranch = getFireworkDirection('palm', 7, 70, 0.2, 0.5)
    expect(first.direction[1]).toBeGreaterThan(0)
    expect(first.direction[0]).toBeCloseTo(sameBranch.direction[0], 10)
    expect(first.direction[2]).toBeCloseTo(sameBranch.direction[2], 10)
  })

  it('柳枝与马尾方向偏下，马尾的下垂更集中', () => {
    const willow = getFireworkDirection('willow', 0, 100, 0.3, 0.2)
    const horsetail = getFireworkDirection('horsetail', 0, 100, 0.3, 0.2)
    expect(willow.direction[1]).toBeLessThan(0)
    expect(horsetail.direction[1]).toBeLessThan(willow.direction[1])
  })

  it('双层烟花通过两种不同初始半径形成内外层', () => {
    expect(getFireworkDirection('double', 0, 100, 0.2, 0.8).speedScale).toBe(0.62)
    expect(getFireworkDirection('double', 1, 100, 0.2, 0.8).speedScale).toBe(1)
  })

  it('十字分裂的母星仍从球形方向向外扩散，分裂应由后续次级事件完成', () => {
    const sample = getFireworkDirection('crossette', 0, 100, 0.25, 0.9)
    expect(sample.direction[1]).toBeGreaterThan(0.7)
    expect(Math.hypot(...sample.direction)).toBeCloseTo(1, 10)
  })

  it('十字分裂的次级星沿四个交叉方向散开，而不是再次形成球体', () => {
    const directions = [0, 1, 2, 3].map(index =>
      getFireworkDirection('crossette', index, 18, 0.5, 0.5, 1).direction,
    )
    expect(directions.map(direction => Math.abs(direction[1])).every(value => value < 0.01)).toBe(true)
    expect(directions[0][0]).toBeCloseTo(1, 5)
    expect(directions[1][2]).toBeCloseTo(1, 5)
    expect(directions[2][0]).toBeCloseTo(-1, 5)
    expect(directions[3][2]).toBeCloseTo(-1, 5)
  })

  it('冠菊与落叶使用更强下坠，蜂群和飞游星保持更灵活的运动', () => {
    expect(getFireworkGravityScale('kamuro')).toBeGreaterThan(1)
    expect(getFireworkGravityScale('falling-leaves')).toBeGreaterThan(getFireworkGravityScale('kamuro'))
    expect(getFireworkGravityScale('bees')).toBeLessThan(1)
    expect(getFireworkGravityScale('darting-stars')).toBeLessThan(getFireworkGravityScale('bees'))
  })

  it('无效随机输入也会产生有限且归一化的方向', () => {
    const sample = getFireworkDirection('peony', Number.NaN, 0, Number.NaN, Number.POSITIVE_INFINITY)
    expect(sample.direction.every(Number.isFinite)).toBe(true)
    expect(Math.hypot(...sample.direction)).toBeCloseTo(1, 10)
  })
})


describe('七彩祥云专属视觉参数', () => {
  it('七彩祥云拥有独立预设与旋卷方向分布', () => {
    expect(getFireworkPreset('rainbow-cloud').pattern).toBe('rainbow-cloud')
    const sample = getFireworkDirection('rainbow-cloud', 12, 120, 0.37, 0.72)
    expect(sample.direction.every(Number.isFinite)).toBe(true)
    expect(Math.hypot(...sample.direction)).toBeCloseTo(1, 10)
  })

  it('颜色按稳定的多色带分布，且输出合法颜色值', () => {
    const colors = Array.from({ length: 21 }, (_, index) => getRainbowCloudColor(index, 21))
    expect(new Set(colors).size).toBeGreaterThan(6)
    expect(colors.every(color => /^#[0-9a-f]{6}$/i.test(color))).toBe(true)
    expect(getRainbowCloudColor(0, 0)).toMatch(/^#[0-9a-f]{6}$/i)
  })
})


describe('火星亮核与尾迹层次', () => {
  it('星体尺寸具有受控变化，不再全部使用完全相同的点大小', () => {
    expect(getFireworkStarSizeScale(0)).toBeCloseTo(0.72)
    expect(getFireworkStarSizeScale(1)).toBeCloseTo(1.34)
    expect(getFireworkStarSizeScale(Number.NaN)).toBeCloseTo(1.03)
  })

  it('尾迹从亮核向后逐段衰减，长尾预设保留更高亮度', () => {
    const head = getFireworkTrailIntensity(1, 0, 9)
    const tail = getFireworkTrailIntensity(1, 8, 9)
    const willowHead = getFireworkTrailIntensity(2.4, 0, 9)
    expect(head).toBeGreaterThan(tail)
    expect(willowHead).toBeGreaterThan(head)
    expect(getFireworkTrailIntensity(Number.NaN, 0, 9)).toBeGreaterThan(0)
  })
})

describe('组合烟花发射时序', () => {
  it('每种阵型都是 10 发，且参数有效', () => {
    for (const formation of ['straight', 'fan', 'v', 'z', 'finale'] as const) {
      const shots = getCakeShots(formation)
      expect(shots).toHaveLength(10)
      expect(shots.every(shot => shot.delay >= 0 && Number.isFinite(shot.offsetX) && Number.isFinite(shot.velocityX))).toBe(true)
    }
  })

  it('扇形与 V 形左右对称', () => {
    for (const formation of ['fan', 'v'] as const) {
      expect(getCakeShots(formation).reduce((sum, shot) => sum + shot.velocityX, 0)).toBeCloseTo(0)
    }
  })
})

describe('图案弹、雷鸣弹与笛音', () => {
  it('心形、五角星、笑脸都排在正对镜头的平面上且方向有效', () => {
    for (const pattern of ['heart', 'star', 'smiley'] as const) {
      for (let i = 0; i < 100; i++) {
        const sample = getFireworkDirection(pattern, i, 100, 0.5, 0.5)
        expect(sample.direction[2]).toBe(0)
        expect(Math.hypot(...sample.direction)).toBeCloseTo(1, 8)
        expect(sample.speedScale).toBeGreaterThan(0)
        expect(sample.speedScale).toBeLessThanOrEqual(1.05)
      }
    }
  })

  it('雷鸣弹星体少而短命，笛音弹螺旋升空', () => {
    expect(getFireworkBurstParticleCount('salute', 'salute', 145)).toBeLessThan(60)
    expect(getFireworkParticleLifetime('salute', 0, 1, 1)).toBeLessThan(0.6)
    expect(getFireworkPreset('whistle-tourbillon').spiral).toBe(true)
  })
})
