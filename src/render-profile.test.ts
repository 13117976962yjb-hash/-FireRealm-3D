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
