/** 爆开瞬间照亮天空与水面的能量：叠加有上限，随时间指数衰减。 */
export function addSkyFlash(current: number, amount = 0.55): number {
  const base = Number.isFinite(current) ? Math.max(0, current) : 0
  return Math.min(1, base + (Number.isFinite(amount) ? Math.max(0, amount) : 0))
}

export function decaySkyFlash(current: number, deltaSeconds: number): number {
  if (!Number.isFinite(current) || !Number.isFinite(deltaSeconds)) return 0
  const next = Math.max(0, current) * Math.exp(-Math.max(0, deltaSeconds) / 0.7)
  return next < 0.002 ? 0 : next
}
