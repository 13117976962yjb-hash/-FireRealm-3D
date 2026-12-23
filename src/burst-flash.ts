export type BurstFlashVisual = { scale: number; opacity: number }

/** Short, expanding optical flash envelope for emissive particle-based fireworks. */
export function getBurstFlashVisual(age: number, life: number, baseScale = 1): BurstFlashVisual {
  const safeLife = Number.isFinite(life) && life > 0 ? life : 0.16
  const safeAge = Number.isFinite(age) ? Math.max(0, age) : 0
  const safeBase = Number.isFinite(baseScale) ? Math.max(0.1, Math.min(10, baseScale)) : 1
  const progress = Math.min(1, safeAge / safeLife)
  const fadeIn = Math.min(1, safeAge / 0.008)
  const fadeOut = Math.pow(1 - progress, 2.35)
  return {
    scale: Math.min(35, safeBase * (0.82 + 3.05 * progress)),
    opacity: Math.max(0, Math.min(1, 0.72 * fadeIn * fadeOut)),
  }
}
