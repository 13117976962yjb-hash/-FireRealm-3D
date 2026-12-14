import { Vector3 } from 'three'

export type SmokePuff = {
  position: Vector3
  velocity: Vector3
  age: number
  life: number
  sizeScale: number
  opacityScale: number
  liftScale: number
  turbulenceScale: number
  turbulencePhase: number
}

/** Create a small, low-energy smoke cloud around an aerial burst. */
export function createSmokePuffs(origin: Vector3, count = 9, random: () => number = Math.random): SmokePuff[] {
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.min(16, Math.floor(count))) : 0
  return Array.from({ length: safeCount }, () => {
    const angle = random() * Math.PI * 2
    const spread = 0.15 + random() * 0.55
    return {
      position: origin.clone().add(new Vector3(Math.cos(angle) * spread, (random() - 0.5) * 0.45, Math.sin(angle) * spread)),
      velocity: new Vector3(Math.cos(angle) * (0.12 + random() * 0.22), 0.18 + random() * 0.3, Math.sin(angle) * (0.12 + random() * 0.22)),
      age: 0,
      life: 2.4 + random() * 1.2,
      sizeScale: 0.72 + random() * 0.62,
      opacityScale: 0.48 + random() * 0.52,
      liftScale: 0.72 + random() * 0.58,
      turbulenceScale: 0.65 + random() * 0.9,
      turbulencePhase: random() * Math.PI * 2,
    }
  })
}

/** Slowly lift and diffuse smoke without allocating new vectors each frame. */
export function stepSmokePuff(puff: SmokePuff, deltaSeconds: number): boolean {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return puff.age < puff.life
  const dt = Math.min(deltaSeconds, 0.04)
  puff.age += dt
  puff.velocity.y += 0.24 * puff.liftScale * dt
  puff.velocity.x += Math.sin(puff.age * 1.7 + puff.turbulencePhase) * 0.035 * puff.turbulenceScale * dt
  puff.velocity.z += Math.cos(puff.age * 1.35 + puff.turbulencePhase * 1.3) * 0.035 * puff.turbulenceScale * dt
  puff.velocity.multiplyScalar(Math.exp(-0.22 * dt))
  puff.position.addScaledVector(puff.velocity, dt)
  return puff.age < puff.life
}


export type SmokePuffVisual = { sizeScale: number; opacity: number }

/** Expanding, independently fading smoke lobes; values are normalized for GPU attributes. */
export function getSmokePuffVisual(age: number, life: number, baseSize: number, opacityScale = 1): SmokePuffVisual {
  const safeLife = Number.isFinite(life) && life > 0 ? life : 1
  const safeAge = Number.isFinite(age) ? Math.max(0, age) : 0
  const size = Number.isFinite(baseSize) ? Math.min(2, Math.max(0.4, baseSize)) : 1
  const progress = Math.min(1, safeAge / safeLife)
  const fadeIn = Math.min(1, safeAge / 0.18)
  const fadeOut = Math.min(1, Math.max(0, (1 - progress) / 0.42))
  const safeOpacityScale = Number.isFinite(opacityScale) ? Math.min(1.2, Math.max(0, opacityScale)) : 1
  const envelope = fadeIn * fadeOut
  // 爆炸后的短暂环境光会照亮新生烟团，随后迅速回落到自然烟雾亮度。
  const burstIllumination = 1 + 0.34 * Math.exp(-safeAge * 8)
  return {
    sizeScale: size * (1 + 1.45 * progress),
    opacity: Math.min(0.78, 0.62 * safeOpacityScale * envelope * burstIllumination),
  }
}


/** Irregular, multi-scale smoke mask; avoids the obvious circular sprite edge. */
export function getSmokeTextureAlpha(u: number, v: number): number {
  if (!Number.isFinite(u) || !Number.isFinite(v)) return 0
  const x = (u - 0.5) * 2
  const y = (v - 0.5) * 2
  const radius = Math.sqrt(x * x + y * y)
  const broad = Math.sin(x * 3.1 + Math.cos(y * 2.2)) * 0.10
    + Math.cos(y * 3.7 - x * 1.8) * 0.075
  const fine = Math.sin(x * 9.4 + y * 5.7) * Math.cos(y * 8.1 - x * 4.3) * 0.045
  const boundary = 0.82 + broad + fine
  const edge = Math.max(0, Math.min(1, (boundary - radius) / 0.24))
  const softEdge = edge * edge * (3 - 2 * edge)
  const wisps = 0.58 + 0.42 * (0.5 + 0.5 * Math.sin(x * 7.2 + Math.sin(y * 5.1)) * Math.cos(y * 6.4 - x * 2.7))
  const centerFade = 0.78 + 0.22 * Math.min(1, radius * 1.7)
  return Math.max(0, Math.min(1, softEdge * wisps * centerFade))
}

/** Add per-puff point size and alpha attributes to Three.js PointsMaterial shaders. */
export function injectSmokeAttributes(vertexShader: string, fragmentShader: string): { vertexShader: string; fragmentShader: string } {
  if (!vertexShader.includes('#include <common>') || !vertexShader.includes('gl_PointSize = size;')) {
    throw new Error('Three.js smoke vertex shader is missing required point chunks.')
  }
  if (!fragmentShader.includes('#include <common>') || !fragmentShader.includes('#include <color_fragment>')) {
    throw new Error('Three.js smoke fragment shader is missing required color chunks.')
  }
  return {
    vertexShader: vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSmokeSize;\nattribute float aSmokeOpacity;\nvarying float vSmokeOpacity;')
      .replace('gl_PointSize = size;', 'gl_PointSize = size * aSmokeSize;\n vSmokeOpacity = aSmokeOpacity;'),
    fragmentShader: fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSmokeOpacity;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vSmokeOpacity;'),
  }
}
