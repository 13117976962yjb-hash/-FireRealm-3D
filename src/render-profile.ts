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


/**
 * Mobile frame-rate governor: preserve burst geometry and effects while
 * reducing only render resolution under sustained load. Hysteresis prevents
 * visible resolution oscillation around the target frame rate.
 */
export function getAdaptivePixelRatio(
  current: number,
  base: number,
  fps: number,
  isMobile: boolean,
): number {
  if (!isMobile || !Number.isFinite(base) || base <= 0 || !Number.isFinite(fps)) return base
  const safeCurrent = Number.isFinite(current) && current > 0 ? current : base
  const floor = Math.max(0.65, base * 0.65)
  if (fps < 42) return Math.max(floor, Math.round((safeCurrent - 0.1) * 100) / 100)
  if (fps > 56) return Math.min(base, Math.round((safeCurrent + 0.05) * 100) / 100)
  return Math.min(base, Math.max(floor, safeCurrent))
}

export type AdaptiveDprState = {
  lowFpsStreak: number
  highFpsStreak: number
}

/**
 * Require sustained low/high FPS samples before resizing mobile EffectComposer
 * and UnrealBloomPass render targets, preventing flicker and GPU stutter.
 */
export function stepAdaptivePixelRatio(
  current: number,
  base: number,
  fps: number,
  isMobile: boolean,
  state: AdaptiveDprState,
): { nextPixelRatio: number; state: AdaptiveDprState } {
  if (!isMobile || !Number.isFinite(base) || base <= 0 || !Number.isFinite(fps)) {
    return { nextPixelRatio: base, state: { lowFpsStreak: 0, highFpsStreak: 0 } }
  }
  const safeCurrent = Number.isFinite(current) && current > 0 ? current : base
  const next = getAdaptivePixelRatio(safeCurrent, base, fps, true)
  if (fps < 42 && next < safeCurrent - 0.005) {
    const lowFpsStreak = state.lowFpsStreak + 1
    if (lowFpsStreak >= 2) {
      return { nextPixelRatio: next, state: { lowFpsStreak: 0, highFpsStreak: 0 } }
    }
    return { nextPixelRatio: safeCurrent, state: { lowFpsStreak, highFpsStreak: 0 } }
  }
  if (fps > 56 && next > safeCurrent + 0.005) {
    const highFpsStreak = state.highFpsStreak + 1
    if (highFpsStreak >= 4) {
      return { nextPixelRatio: next, state: { lowFpsStreak: 0, highFpsStreak: 0 } }
    }
    return { nextPixelRatio: safeCurrent, state: { lowFpsStreak: 0, highFpsStreak } }
  }
  return { nextPixelRatio: safeCurrent, state: { lowFpsStreak: 0, highFpsStreak: 0 } }
}


export type VisualEffectsProfile = {
  bloomEnabled: boolean
  bloomScale: number
  bloomStrength: number
  ribbonTrails: boolean
}

/** Post effects scale independently from particle budgets and adaptive render resolution. */
export function getVisualEffectsProfile(quality: RenderQuality, isMobile: boolean, tier: DeviceRenderProfile['tier']): VisualEffectsProfile {
  if (quality === '省电') return { bloomEnabled: false, bloomScale: 0, bloomStrength: 0, ribbonTrails: false }
  if (!isMobile) {
    return quality === '极致'
      ? { bloomEnabled: true, bloomScale: 0.72, bloomStrength: 0.85, ribbonTrails: true }
      : { bloomEnabled: true, bloomScale: 0.48, bloomStrength: 0.62, ribbonTrails: true }
  }
  if (tier === 'mobile-low') {
    return quality === '极致'
      ? { bloomEnabled: true, bloomScale: 0.22, bloomStrength: 0.16, ribbonTrails: false }
      : { bloomEnabled: false, bloomScale: 0, bloomStrength: 0, ribbonTrails: false }
  }
  return quality === '极致'
    ? { bloomEnabled: true, bloomScale: 0.45, bloomStrength: 0.40, ribbonTrails: true }
    // 泛光缓冲太小时，强光周围会出现方形色块，所以不能低于 0.32。
    : { bloomEnabled: true, bloomScale: 0.32, bloomStrength: 0.26, ribbonTrails: true }
}


/** Per-shell target density; the existing device particleLimit remains the hard ceiling. */
export function getBurstTargetParticleCount(
  quality: RenderQuality,
  isMobile: boolean,
  tier: DeviceRenderProfile['tier'],
): number {
  if (quality === '省电') return isMobile ? 300 : 320
  if (quality === '均衡') return isMobile ? 600 : 900
  return isMobile ? (tier === 'mobile-low' ? 1050 : 1100) : 1900
}
