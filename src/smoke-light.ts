/** 烟雾受烟花照明的强度：纯函数，便于测试。返回值均在 0..1。 */

/** 爆开后自身火光迅速减弱。 */
export function getSmokeSelfLight(age: number): number {
  return Number.isFinite(age) ? Math.exp(-Math.max(0, age) / 0.9) : 0
}

/** 别处的新爆炸照亮旧烟雾：越远越弱，超出范围为 0。 */
export function getSmokeFlashLight(distance: number, range = 22): number {
  if (!Number.isFinite(distance) || !(range > 0)) return 0
  const near = Math.max(0, 1 - Math.max(0, distance) / range)
  return near * near
}
