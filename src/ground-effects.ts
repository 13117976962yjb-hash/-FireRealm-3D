/** 地面与架设类烟花的发射几何：返回相对发射器的位置偏移和初速度。纯函数，便于测试。 */
export type GroundEffectKind = 'waterfall' | 'spinner' | 'wheel' | 'sparkler'

export type GroundSample = { offset: [number, number, number]; velocity: [number, number, number] }

export const GROUND_EFFECTS: Record<GroundEffectKind, { duration: number; interval: number; count: number; height: number; depth: number }> = {
  waterfall: { duration: 4.5, interval: 0.16, count: 80, height: 4, depth: -7 },
  spinner: { duration: 3.6, interval: 0.08, count: 18, height: -7.5, depth: 0 },
  wheel: { duration: 4, interval: 0.09, count: 24, height: -0.5, depth: -2 },
  sparkler: { duration: 4, interval: 0.1, count: 22, height: -4.5, depth: 3 },
}

export function sampleGroundEffect(kind: GroundEffectKind, index: number, count: number, elapsed: number, random: () => number): GroundSample {
  const slot = (index + random()) / Math.max(1, count)
  if (kind === 'waterfall') {
    return { offset: [(slot - 0.5) * 46, 0, (random() - 0.5) * 0.4], velocity: [(random() - 0.5) * 0.6, -random() * 2, 0] }
  }
  if (kind === 'spinner') {
    // 两股对向火花贴地旋转；同一批内按时间错开，形成螺旋。
    const angle = elapsed * 13 + (index % 2) * Math.PI + slot * 1.1
    const speed = 15 + random() * 10
    return { offset: [0, 0, 0], velocity: [Math.cos(angle) * speed, 1 + random() * 2.5, Math.sin(angle) * speed * 0.5] }
  }
  if (kind === 'wheel') {
    // 三个喷口沿圆周旋转，火花按切线方向甩出。
    const angle = elapsed * 7 + (index % 3) * (Math.PI * 2 / 3) + slot * 0.35
    const speed = 13 + random() * 5
    return {
      offset: [Math.cos(angle) * 5.5, Math.sin(angle) * 5.5, 0],
      velocity: [-Math.sin(angle) * speed, Math.cos(angle) * speed, (random() - 0.5) * 0.5],
    }
  }
  const azimuth = random() * Math.PI * 2
  const height = random() * 2 - 1
  const ring = Math.sqrt(Math.max(0, 1 - height * height))
  const speed = 9 + random() * 16
  return { offset: [0, 0, 0], velocity: [Math.cos(azimuth) * ring * speed, height * speed, Math.sin(azimuth) * ring * speed] }
}
