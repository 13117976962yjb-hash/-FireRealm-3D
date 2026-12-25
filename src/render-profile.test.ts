import { describe, expect, it } from 'vitest'
import { getAdaptivePixelRatio, getDeviceRenderProfile } from './render-profile'

describe('getDeviceRenderProfile', () => {
  it('preserves desktop quality budgets', () => {
    expect(getDeviceRenderProfile({ quality: '均衡', isMobile: false, hardwareConcurrency: 8, deviceMemory: 8, devicePixelRatio: 3 }))
      .toEqual({ particleLimit: 1500, pixelRatio: 1.6, tier: 'desktop' })
  })

  it('uses a lower concurrent workload on low-memory phones without removing burst layers', () => {
    expect(getDeviceRenderProfile({ quality: '均衡', isMobile: true, hardwareConcurrency: 8, deviceMemory: 4, devicePixelRatio: 3 }))
      .toEqual({ particleLimit: 850, pixelRatio: 1.1, tier: 'mobile-low' })
  })

  it('retains a higher budget for capable phones', () => {
    expect(getDeviceRenderProfile({ quality: '极致', isMobile: true, hardwareConcurrency: 8, deviceMemory: 8, devicePixelRatio: 2 }))
      .toEqual({ particleLimit: 1700, pixelRatio: 1.5, tier: 'mobile-standard' })
  })

  it('falls back safely when device capability data is unavailable', () => {
    expect(getDeviceRenderProfile({ quality: '省电', isMobile: true, hardwareConcurrency: 0, deviceMemory: 0, devicePixelRatio: 0 }))
      .toEqual({ particleLimit: 450, pixelRatio: 0.85, tier: 'mobile-low' })
  })
})


describe('getAdaptivePixelRatio', () => {
  it('reduces mobile render resolution under sustained low frame rate', () => {
    expect(getAdaptivePixelRatio(1.1, 1.1, 35, true)).toBe(1)
  })

  it('never drops below the mobile quality floor', () => {
    expect(getAdaptivePixelRatio(0.75, 1.1, 20, true)).toBeCloseTo(0.715, 5)
    expect(getAdaptivePixelRatio(0.72, 1.1, 20, true)).toBeCloseTo(0.715, 5)
  })

  it('recovers gradually after frame rate stabilizes', () => {
    expect(getAdaptivePixelRatio(0.9, 1.1, 60, true)).toBe(0.95)
  })

  it('does not alter desktop rendering or fluctuate in the hysteresis band', () => {
    expect(getAdaptivePixelRatio(1.6, 1.6, 30, false)).toBe(1.6)
    expect(getAdaptivePixelRatio(1, 1.1, 48, true)).toBe(1)
  })
})


describe('档位相关视觉后处理策略', () => {
  it('桌面均衡与极致启用不同分辨率的 Bloom，省电关闭', async () => {
    const { getVisualEffectsProfile } = await import('./render-profile')
    expect(getVisualEffectsProfile('省电', false, 'desktop').bloomEnabled).toBe(false)
    expect(getVisualEffectsProfile('均衡', false, 'desktop').bloomScale).toBe(0.48)
    expect(getVisualEffectsProfile('极致', false, 'desktop').bloomScale).toBeGreaterThan(0.48)
  })
  it('手机低档关闭 Bloom，中高档使用更低采样比例', async () => {
    const { getVisualEffectsProfile } = await import('./render-profile')
    expect(getVisualEffectsProfile('省电', true, 'mobile-low').bloomEnabled).toBe(false)
    expect(getVisualEffectsProfile('均衡', true, 'mobile-low').bloomEnabled).toBe(false)
    expect(getVisualEffectsProfile('均衡', true, 'mobile-standard').bloomScale).toBeLessThan(0.2)
    expect(getVisualEffectsProfile('均衡', true, 'mobile-standard').ribbonTrails).toBe(false)
  })
  it('仅中高画质启用宽度拖尾', async () => {
    const { getVisualEffectsProfile } = await import('./render-profile')
    expect(getVisualEffectsProfile('省电', false, 'desktop').ribbonTrails).toBe(false)
    expect(getVisualEffectsProfile('均衡', false, 'desktop').ribbonTrails).toBe(true)
  })
})


describe('单发烟花目标密度', () => {
  it('将单发密度按档位设置，同时不替代设备总预算', async () => {
    const { getBurstTargetParticleCount } = await import('./render-profile')
    expect(getBurstTargetParticleCount('省电', false, 'desktop')).toBeGreaterThanOrEqual(250)
    expect(getBurstTargetParticleCount('省电', false, 'desktop')).toBeLessThanOrEqual(400)
    expect(getBurstTargetParticleCount('均衡', false, 'desktop')).toBeGreaterThanOrEqual(700)
    expect(getBurstTargetParticleCount('均衡', false, 'desktop')).toBeLessThanOrEqual(1200)
    expect(getBurstTargetParticleCount('极致', false, 'desktop')).toBeGreaterThanOrEqual(1500)
    expect(getBurstTargetParticleCount('极致', false, 'desktop')).toBeLessThanOrEqual(2800)
    expect(getBurstTargetParticleCount('极致', true, 'mobile-low')).toBeLessThanOrEqual(1200)
    expect(getBurstTargetParticleCount('均衡', true, 'mobile-standard')).toBeGreaterThanOrEqual(350)
    expect(getBurstTargetParticleCount('均衡', true, 'mobile-standard')).toBeLessThanOrEqual(500)
  })
})

describe('移动端自适应 DPR 连续采样防抖', () => {
  it('单次掉帧不立即缩放 RenderTarget，连续 2 次低帧才下调', async () => {
    const { stepAdaptivePixelRatio } = await import('./render-profile')
    let state = { lowFpsStreak: 0, highFpsStreak: 0 }
    const first = stepAdaptivePixelRatio(1.25, 1.25, 35, true, state)
    expect(first.nextPixelRatio).toBe(1.25)
    expect(first.state.lowFpsStreak).toBe(1)
    const second = stepAdaptivePixelRatio(first.nextPixelRatio, 1.25, 35, true, first.state)
    expect(second.nextPixelRatio).toBe(1.15)
    expect(second.state).toEqual({ lowFpsStreak: 0, highFpsStreak: 0 })
  })

  it('连续 4 次高帧才回升 DPR，避免在阈值附近抖动', async () => {
    const { stepAdaptivePixelRatio } = await import('./render-profile')
    let state = { lowFpsStreak: 0, highFpsStreak: 0 }
    let dpr = 1.0
    for (let i = 0; i < 3; i++) {
      const step = stepAdaptivePixelRatio(dpr, 1.25, 60, true, state)
      dpr = step.nextPixelRatio
      state = step.state
      expect(dpr).toBe(1.0)
    }
    const fourth = stepAdaptivePixelRatio(dpr, 1.25, 60, true, state)
    expect(fourth.nextPixelRatio).toBe(1.05)
    expect(fourth.state).toEqual({ lowFpsStreak: 0, highFpsStreak: 0 })
  })

  it('桌面端忽略抖动计数并保持基准 DPR', async () => {
    const { stepAdaptivePixelRatio } = await import('./render-profile')
    const result = stepAdaptivePixelRatio(1.6, 1.6, 20, false, { lowFpsStreak: 5, highFpsStreak: 0 })
    expect(result.nextPixelRatio).toBe(1.6)
    expect(result.state).toEqual({ lowFpsStreak: 0, highFpsStreak: 0 })
  })
})
