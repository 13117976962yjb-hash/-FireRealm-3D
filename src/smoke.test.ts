import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { createSmokePuffs, getSmokeBurstProfile, getSmokeLayerVisual, getSmokePuffVisual, getSmokeTextureAlpha, injectSmokeAttributes, SMOKE_LAYER_COUNT, SMOKE_TEXTURE_ALPHA_SCALE, stepSmokePuff } from './smoke'

describe('烟花烟雾扩散', () => {
  it('渲染分配与逐帧更新使用同一烟雾层数', () => {
    expect(SMOKE_LAYER_COUNT).toBe(3)
    expect(getSmokeLayerVisual(0.5, 0.8, 0).sizeScale).toBeGreaterThan(0)
    expect(getSmokeLayerVisual(0.5, 0.8, 1).sizeScale).toBeGreaterThan(0)
    expect(getSmokeLayerVisual(0.5, 0.8, 2).sizeScale).toBeGreaterThan(0)
  })

  it('自定义轮廓使用更轻、更小的烟雾，避免遮挡形状', () => {
    const custom = getSmokeBurstProfile(true, '均衡')
    const normal = getSmokeBurstProfile(false, '均衡')
    expect(custom.count).toBeLessThan(normal.count)
    expect(custom.sizeScale).toBeLessThan(normal.sizeScale)
    expect(custom.opacityScale).toBeLessThan(normal.opacityScale)
    expect(custom.count).toBeGreaterThan(0)
    expect(custom.opacityScale).toBeGreaterThan(0)
    for (const quality of ['省电', '均衡', '极致'] as const) {
      const profile = getSmokeBurstProfile(true, quality)
      expect(profile.count).toBeGreaterThan(0)
      expect(profile.count).toBeLessThanOrEqual(5)
      expect(profile.sizeScale).toBeGreaterThan(0)
      expect(profile.opacityScale).toBeGreaterThan(0)
    }
  })

  it('生成数量受限且从爆点附近开始', () => {
    const origin = new Vector3(1, 2, 3)
    const puffs = createSmokePuffs(origin, 99, () => 0.5)
    expect(puffs).toHaveLength(20)
    expect(puffs.every(puff => puff.position.distanceTo(origin) < 3.5)).toBe(true)
    expect(puffs.every(puff => puff.life >= 3.8 && puff.life <= 5.6)).toBe(true)
  })

  it('手绘烟花使用更紧凑、短寿命的烟雾，不遮挡自定义轮廓', () => {
    const origin = new Vector3(1, 2, 3)
    const custom = createSmokePuffs(origin, 3, () => 0.5, true)
    const normal = createSmokePuffs(origin, 3, () => 0.5, false)
    expect(custom).toHaveLength(3)
    expect(custom.every(puff => puff.position.distanceTo(origin) < 1.3)).toBe(true)
    expect(custom.every(puff => puff.life >= 2.2 && puff.life <= 3.1)).toBe(true)
    expect(custom.every(puff => puff.sizeScale < normal[0].sizeScale)).toBe(true)
    expect(custom.every(puff => puff.opacityScale < normal[0].opacityScale)).toBe(true)
  })

  it('烟雾采样覆盖爆点中心，不能只在外围形成空心烟环', () => {
    const puff = createSmokePuffs(new Vector3(), 1, () => 0)[0]
    expect(puff.position.length()).toBeLessThan(0.5)
  })

  it('烟雾缓慢上升并随时间扩散', () => {
    const puff = createSmokePuffs(new Vector3(), 1, () => 0.5)[0]
    const initialY = puff.position.y
    stepSmokePuff(puff, 1 / 60)
    expect(puff.position.y).toBeGreaterThan(initialY)
    expect(puff.age).toBeCloseTo(1 / 60)
  })

  it('烟雾冷却后浮力逐渐减弱，三轴扰动持续改变运动方向', () => {
    const puff = createSmokePuffs(new Vector3(), 1, () => 0.5)[0]
    const initialVelocity = puff.velocity.clone()
    for (let frame = 0; frame < 120; frame++) stepSmokePuff(puff, 1 / 60)
    expect(puff.age).toBeCloseTo(2)
    expect(puff.velocity.x).not.toBeCloseTo(initialVelocity.x)
    expect(puff.velocity.z).not.toBeCloseTo(initialVelocity.z)
    expect(puff.position.y).toBeGreaterThan(0)
    expect([puff.position.x, puff.position.y, puff.position.z, puff.velocity.x, puff.velocity.y, puff.velocity.z].every(Number.isFinite)).toBe(true)
  })

  it('烟雾沿观赏视角的横向与纵向展开，而不是压成水平细带', () => {
    const puff = createSmokePuffs(new Vector3(), 1, () => 0.25)[0]
    expect(Math.abs(puff.position.y)).toBeGreaterThan(0.65)
    expect(Math.abs(puff.position.z)).toBeLessThan(1)
  })

  it('达到寿命后停止更新并标记为死亡', () => {
    const puff = createSmokePuffs(new Vector3(), 1, () => 0)[0]
    puff.life = 0.02
    expect(stepSmokePuff(puff, 0.04)).toBe(false)
  })

  it('无效时间不会污染烟雾状态', () => {
    const puff = createSmokePuffs(new Vector3(), 1, () => 0.5)[0]
    const before = puff.position.clone()
    stepSmokePuff(puff, Number.NaN)
    expect(puff.position.equals(before)).toBe(true)
    expect(puff.age).toBe(0)
  })
})


describe('烟雾体积层次与着色', () => {
  it('烟雾更新可复用输出对象，避免逐帧分配', () => {
    const layerOut = { offsetX: 0, offsetY: 0, offsetZ: 0, sizeScale: 1, opacityScale: 0.72 }
    const puffOut = { sizeScale: 1, opacity: 0 }
    expect(getSmokeLayerVisual(0.5, 0.8, 2, layerOut)).toBe(layerOut)
    expect(getSmokePuffVisual(0.5, 3, 1, 1, puffOut)).toBe(puffOut)
    const firstOffset = layerOut.offsetX
    getSmokeLayerVisual(1.5, 1.1, 1, layerOut)
    expect(layerOut.offsetX).not.toBe(firstOffset)
  })

  it('每团烟雾由两个不同尺度和偏移的柔和层构成', () => {
    const core = getSmokeLayerVisual(0.8, 1.2, 0)
    const upper = getSmokeLayerVisual(0.8, 1.2, 1)
    const wisp = getSmokeLayerVisual(0.8, 1.2, 2)
    expect(core.sizeScale).toBe(0.86)
    expect(core.opacityScale).toBe(0.62)
    expect(upper.sizeScale).toBeGreaterThan(core.sizeScale * 0.95)
    expect(upper.opacityScale).toBeLessThan(core.opacityScale)
    expect(wisp.sizeScale).toBeLessThan(upper.sizeScale)
    expect(wisp.opacityScale).toBeLessThan(upper.opacityScale)
    expect(Math.abs(wisp.offsetX)).toBeGreaterThan(0)
    expect(Math.abs(upper.offsetY)).toBeGreaterThan(0.1)
    expect(Math.abs(upper.offsetZ)).toBeLessThan(0.3)
    expect([core, upper].every(layer => Object.values(layer).every(Number.isFinite))).toBe(true)
    expect(getSmokeLayerVisual(Number.NaN, Number.NaN, Number.NaN)).toEqual({
      offsetX: 0, offsetY: 0, offsetZ: 0, sizeScale: 0.86, opacityScale: 0.62,
    })
  })

  it('烟雾随生命周期膨胀，并在消散时降低透明度', () => {
    const early = getSmokePuffVisual(0.2, 3, 1)
    const late = getSmokePuffVisual(2.8, 3, 1)
    expect(late.sizeScale).toBeGreaterThan(early.sizeScale)
    expect(late.opacity).toBeLessThan(early.opacity)
  })

  it('不同烟团保留独立大小，且透明度不会超出范围', () => {
    const small = getSmokePuffVisual(0.7, 3, 0.7)
    const large = getSmokePuffVisual(0.7, 3, 1.4)
    expect(large.sizeScale).toBeGreaterThan(small.sizeScale)
    expect(small.opacity).toBeGreaterThanOrEqual(0)
    expect(small.opacity).toBeLessThanOrEqual(0.9)
  })

  it('爆炸初期烟团受短暂照亮，随后回落，且各烟团密度独立', () => {
    const fresh = getSmokePuffVisual(0.2, 3, 1, 1)
    const dim = getSmokePuffVisual(0.2, 3, 1, 0.5)
    const settled = getSmokePuffVisual(1.2, 3, 1, 1)
    expect(fresh.opacity).toBeGreaterThan(settled.opacity)
    expect(dim.opacity).toBeLessThan(fresh.opacity)
    expect(getSmokePuffVisual(0.2, 3, 1, Number.NaN).opacity).toBe(fresh.opacity)
  })

  it('烟雾纹理边缘不规则、柔和且结果确定', () => {
    const center = getSmokeTextureAlpha(0.5, 0.5)
    expect(Math.round(center * SMOKE_TEXTURE_ALPHA_SCALE)).toBeGreaterThan(20)
    expect(center).toBeGreaterThan(0.35)
    expect(center).toBeLessThan(0.95)
    const shoulder = getSmokeTextureAlpha(0.5, 0.68)
    const sideBillow = getSmokeTextureAlpha(0.69, 0.5)
    expect(shoulder).toBeGreaterThan(center * 0.28)
    expect(sideBillow).toBeGreaterThan(center * 0.22)
    expect(SMOKE_TEXTURE_ALPHA_SCALE).toBeGreaterThanOrEqual(200)
    const edgeA = getSmokeTextureAlpha(0.98, 0.5)
    const edgeB = getSmokeTextureAlpha(0.82, 0.5)
    expect(center).toBeGreaterThan(edgeA)
    const ringAlpha = Math.max(...Array.from({ length: 16 }, (_, index) => {
      const angle = index * Math.PI / 8
      return getSmokeTextureAlpha(0.5 + Math.cos(angle) * 0.22, 0.5 + Math.sin(angle) * 0.22)
    }))
    expect(ringAlpha).toBeGreaterThan(center * 0.72)
    expect(edgeA).toBeLessThan(edgeB)
    const repeatSample = getSmokeTextureAlpha(0.72, 0.31)
    expect(repeatSample).toBe(getSmokeTextureAlpha(0.72, 0.31))
    expect(repeatSample).not.toBe(getSmokeTextureAlpha(0.31, 0.31))
    for (let y = 0; y <= 10; y++) {
      for (let x = 0; x <= 10; x++) {
        const alpha = getSmokeTextureAlpha(x / 10, y / 10)
        expect(alpha).toBeGreaterThanOrEqual(0)
        expect(alpha).toBeLessThanOrEqual(1)
      }
    }
    expect(getSmokeTextureAlpha(Number.NaN, 0.5)).toBe(0)
  })

  it('为烟雾顶点注入独立尺寸和片元透明度', () => {
    const result = injectSmokeAttributes(
      '#include <common>\ngl_PointSize = size;',
      '#include <common>\n#include <map_particle_fragment>\n#include <color_fragment>',
    )
    expect(result.vertexShader).toContain('attribute float aSmokeSize;')
    expect(result.vertexShader).toContain('attribute float aSmokePhase;')
    expect(result.vertexShader).toContain('gl_PointSize = size * aSmokeSize;')
    expect(result.fragmentShader).toContain('diffuseColor.a *= vSmokeOpacity;')
    expect(result.fragmentShader).toContain('uniform float uSmokeTime;')
    expect(result.fragmentShader).toContain('varying float vSmokePhase;')
    expect(result.fragmentShader).toContain('float smokeHash(vec2 p)')
    expect(result.fragmentShader).toContain('float smokeNoise(vec2 p)')
    expect(result.fragmentShader).toContain('float smokeFbm(vec2 p)')
    expect(result.fragmentShader).toContain('smokeFbm(flowUv + vec2(8.1, 2.4))')
    expect(result.fragmentShader).toContain('smokeUv += domainWarp * 0.105 + fineWarp * 0.032')
    expect(result.fragmentShader).not.toContain('sin(smokeUv.y * 10.0 + smokePhase)')
    expect(result.fragmentShader).toContain('texture2D(map, clamp(smokeUv, 0.001, 0.999))')
    expect(result.fragmentShader).not.toContain('#include <map_particle_fragment>')
  })

  it('缺失关键着色器片段时明确失败', () => {
    expect(() => injectSmokeAttributes('void main() {}', 'void main() {}')).toThrow()
    expect(() => injectSmokeAttributes('#include <common>\\ngl_PointSize = size;', '#include <common>\\n#include <color_fragment>')).toThrow()
  })
})


describe('爆心轻量烟雾 Sprite', () => {
  it('短暂扩散、保持低透明度并自然消散', async () => {
    const { getSmokeSpriteVisual } = await import('./smoke')
    const early = getSmokeSpriteVisual(0.05, 0.6, 2)
    const late = getSmokeSpriteVisual(0.5, 0.6, 2)
    expect(early.scale).toBeGreaterThan(0)
    expect(late.scale).toBeGreaterThan(early.scale)
    expect(early.opacity).toBeGreaterThan(late.opacity)
    expect(early.opacity).toBeLessThanOrEqual(0.12)
    expect(getSmokeSpriteVisual(0.6, 0.6, 2).opacity).toBe(0)
  })
})
