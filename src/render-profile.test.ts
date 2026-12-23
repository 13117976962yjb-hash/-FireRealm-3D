import { describe, expect, it } from 'vitest'
import { getDeviceRenderProfile } from './render-profile'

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
