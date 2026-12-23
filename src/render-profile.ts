export type RenderQuality = '省电' | '均衡' | '极致'

export type RenderProfileInput = {
  quality: RenderQuality
  isMobile: boolean
  hardwareConcurrency: number
  deviceMemory: number
  devicePixelRatio: number
}

export type DeviceRenderProfile = {
  particleLimit: number
  pixelRatio: number
  tier: 'mobile-low' | 'mobile-standard' | 'desktop'
}

/**
 * Keep the same burst patterns, smoke layers and trail geometry on every device.
 * Only cap simultaneous workload and render resolution for thermally constrained phones.
 */
export function getDeviceRenderProfile(input: RenderProfileInput): DeviceRenderProfile {
  const cores = Number.isFinite(input.hardwareConcurrency) && input.hardwareConcurrency > 0
    ? input.hardwareConcurrency : 4
  const memory = Number.isFinite(input.deviceMemory) && input.deviceMemory > 0
    ? input.deviceMemory : 4
  const dpr = Number.isFinite(input.devicePixelRatio) && input.devicePixelRatio > 0
    ? input.devicePixelRatio : 1

  if (!input.isMobile) {
    const limits = { 省电: 700, 均衡: 1500, 极致: 2600 }
    const ratios = { 省电: 1, 均衡: 1.6, 极致: 2 }
    return { particleLimit: limits[input.quality], pixelRatio: Math.min(dpr, ratios[input.quality]), tier: 'desktop' }
  }

  const lowEnd = memory <= 4 || cores <= 4
  const limits = lowEnd
    ? { 省电: 450, 均衡: 850, 极致: 1200 }
    : { 省电: 600, 均衡: 1150, 极致: 1700 }
  const ratios = lowEnd
    ? { 省电: 0.85, 均衡: 1.1, 极致: 1.25 }
    : { 省电: 1, 均衡: 1.25, 极致: 1.5 }
  return {
    particleLimit: limits[input.quality],
    pixelRatio: Math.min(dpr, ratios[input.quality]),
    tier: lowEnd ? 'mobile-low' : 'mobile-standard',
  }
}
