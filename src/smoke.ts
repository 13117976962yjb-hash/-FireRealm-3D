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

export const SMOKE_LAYER_COUNT = 3

export type SmokeQuality = '省电' | '均衡' | '极致'
export type SmokeBurstProfile = { count: number; sizeScale: number; opacityScale: number }

/** Custom outlines need a lighter smoke veil so the burst silhouette stays readable. */
export function getSmokeBurstProfile(isCustom: boolean, quality: SmokeQuality): SmokeBurstProfile {
  if (isCustom) {
    if (quality === '省电') return { count: 2, sizeScale: 0.52, opacityScale: 0.38 }
    if (quality === '极致') return { count: 5, sizeScale: 0.58, opacityScale: 0.46 }
    return { count: 3, sizeScale: 0.55, opacityScale: 0.42 }
  }
  if (quality === '省电') return { count: 4, sizeScale: 0.64, opacityScale: 0.72 }
  if (quality === '极致') return { count: 8, sizeScale: 0.72, opacityScale: 0.6 }
  return { count: 6, sizeScale: 0.68, opacityScale: 0.5 }
}

/** Create a small, low-energy smoke cloud around an aerial burst. */
export function createSmokePuffs(origin: Vector3, count = 9, random: () => number = Math.random, isCustom = false): SmokePuff[] {
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.min(20, Math.floor(count))) : 0
  return Array.from({ length: safeCount }, () => {
    const angle = random() * Math.PI * 2
    // Custom outlines need a tighter, shorter-lived veil; broad long-lived puffs
    // cover the very silhouette the user is trying to watch.
    const spread = isCustom
      ? 0.10 + Math.sqrt(Math.max(0, Math.min(1, random()))) * 0.95
      : 0.18 + Math.sqrt(Math.max(0, Math.min(1, random()))) * 1.9
    return {
      // Smoke must spread across the camera-facing X/Y plane. Spreading on X/Z
      // collapses the plume into a thin horizontal band when viewed from the front.
      position: origin.clone().add(new Vector3(
        Math.cos(angle) * spread,
        Math.sin(angle) * spread * 0.72 + (random() - 0.5) * (isCustom ? 0.22 : 0.45),
        (random() - 0.5) * (isCustom ? 0.32 : 0.6),
      )),
      velocity: new Vector3(
        Math.cos(angle) * (isCustom ? 0.045 + random() * 0.08 : 0.10 + random() * 0.16),
        (isCustom ? 0.08 : 0.14) + Math.sin(angle) * 0.05 + random() * (isCustom ? 0.05 : 0.08),
        (random() - 0.5) * (isCustom ? 0.08 : 0.14),
      ),
      age: 0,
      life: isCustom ? 2.2 + random() * 0.9 : 4.5 + random() * 1.7,
      sizeScale: isCustom ? 0.58 + random() * 0.28 : 0.88 + random() * 0.5,
      opacityScale: isCustom ? 0.34 + random() * 0.18 : 0.62 + random() * 0.26,
      liftScale: isCustom ? 0.52 + random() * 0.34 : 0.72 + random() * 0.58,
      turbulenceScale: isCustom ? 0.42 + random() * 0.5 : 0.65 + random() * 0.9,
      turbulencePhase: random() * Math.PI * 2,
    }
  })
}

/** Slowly lift and diffuse smoke without allocating new vectors each frame. */
export function stepSmokePuff(puff: SmokePuff, deltaSeconds: number): boolean {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return puff.age < puff.life
  const dt = Math.min(deltaSeconds, 0.04)
  puff.age += dt
  const phase = puff.age * 1.45 + puff.turbulencePhase
  const swirl = Math.sin(phase) * 0.11 * puff.turbulenceScale
  // Buoyancy is strongest just after the burst, then weakens as the plume cools.
  const thermalLift = 0.24 * puff.liftScale * (0.42 + 0.58 * Math.exp(-puff.age * 0.34))
  puff.velocity.y += thermalLift * dt
  // A time-varying curl couples all three axes; independent straight-line drift
  // made the billows look like detached sprites instead of rolling smoke.
  puff.velocity.x += (Math.sin(phase * 1.13) * 0.045 + swirl * 0.32 + Math.cos(phase * 0.61) * 0.028) * dt
  puff.velocity.y += Math.cos(phase * 0.87) * 0.025 * puff.turbulenceScale * dt
  puff.velocity.z += (Math.cos(phase * 0.91) * 0.025 + Math.sin(phase * 0.73) * 0.038) * puff.turbulenceScale * dt
  puff.velocity.multiplyScalar(Math.exp(-0.30 * dt))
  puff.position.addScaledVector(puff.velocity, dt)
  return puff.age < puff.life
}

export type SmokePuffVisual = { sizeScale: number; opacity: number }

export type SmokeLayerVisual = {
  offsetX: number
  offsetY: number
  offsetZ: number
  sizeScale: number
  opacityScale: number
}

/** Three overlapping lobes turn each smoke puff into a soft volume instead of one flat sprite. */
export function getSmokeLayerVisual(age: number, phase: number, layer: number, out: SmokeLayerVisual = { offsetX: 0, offsetY: 0, offsetZ: 0, sizeScale: 1, opacityScale: 0.56 }): SmokeLayerVisual {
  const safeAge = Number.isFinite(age) ? Math.max(0, age) : 0
  const safePhase = Number.isFinite(phase) ? phase : 0
  const safeLayer = Number.isFinite(layer) ? Math.max(0, Math.min(2, Math.floor(layer))) : 0
  const drift = safeAge * 0.7 + safePhase
  if (safeLayer === 0) {
    out.offsetX = 0; out.offsetY = 0; out.offsetZ = 0; out.sizeScale = 0.86; out.opacityScale = 0.62
    return out
  }
  if (safeLayer === 1) {
    // Keep the secondary billow close to the core: widely separated sprites
    // read as a smoke ring instead of a connected, rolling cloud.
    out.offsetX = Math.sin(drift) * 0.34
    out.offsetY = 0.18 + Math.cos(drift * 0.83) * 0.18 + safeAge * 0.10
    out.offsetZ = Math.cos(drift * 0.83) * 0.14
    out.sizeScale = 0.92
    out.opacityScale = 0.38
    return out
  }
  // A smaller, drifting wisp breaks the silhouette without forming an outer halo.
  out.offsetX = Math.cos(drift * 0.91 + 1.2) * 0.56
  out.offsetY = 0.28 + Math.sin(drift * 1.07 + 0.7) * 0.24 + safeAge * 0.06
  out.offsetZ = Math.sin(drift * 1.07 + 0.7) * 0.22
  out.sizeScale = 0.62
  out.opacityScale = 0.22
  return out
}

/** Expanding, independently fading smoke lobes; values are normalized for GPU attributes. */
export function getSmokePuffVisual(age: number, life: number, baseSize: number, opacityScale = 1, out: SmokePuffVisual = { sizeScale: 1, opacity: 0 }): SmokePuffVisual {
  const safeLife = Number.isFinite(life) && life > 0 ? life : 1
  const safeAge = Number.isFinite(age) ? Math.max(0, age) : 0
  const size = Number.isFinite(baseSize) ? Math.min(2, Math.max(0.4, baseSize)) : 1
  const progress = Math.min(1, safeAge / safeLife)
  const fadeIn = Math.min(1, safeAge / 0.12)
  const fadeOut = Math.min(1, Math.max(0, (1 - progress) / 0.42))
  const safeOpacityScale = Number.isFinite(opacityScale) ? Math.min(1.2, Math.max(0, opacityScale)) : 1
  const envelope = fadeIn * fadeOut
  const burstIllumination = 1 + 0.34 * Math.exp(-safeAge * 8)
  out.sizeScale = size * (1 + 0.88 * progress)
  out.opacity = Math.min(0.82, 0.78 * safeOpacityScale * envelope * burstIllumination)
  return out
}

/** Canvas alpha byte scale: keep smoke visible after material and per-puff alpha multiplication. */
export const SMOKE_TEXTURE_ALPHA_SCALE = 255

/** Stable lattice hash used to build deterministic, non-repeating smoke noise. */
function hashNoise2D(x: number, y: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123
  return value - Math.floor(value)
}

function smoothNoise(value: number): number {
  return value * value * (3 - 2 * value)
}

/** Bilinearly interpolated value noise in the normalized 0..1 range. */
function valueNoise2D(x: number, y: number): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const tx = smoothNoise(x - x0)
  const ty = smoothNoise(y - y0)
  const a = hashNoise2D(x0, y0)
  const b = hashNoise2D(x0 + 1, y0)
  const c = hashNoise2D(x0, y0 + 1)
  const d = hashNoise2D(x0 + 1, y0 + 1)
  const top = a + (b - a) * tx
  const bottom = c + (d - c) * tx
  return top + (bottom - top) * ty
}

/** Fractal Brownian motion: broad cloud masses plus smaller wisps. */
function smokeFbm(x: number, y: number): number {
  let frequency = 1
  let amplitude = 0.5
  let total = 0
  let weight = 0
  for (let octave = 0; octave < 4; octave++) {
    total += valueNoise2D(x * frequency + 13.7, y * frequency - 8.3) * amplitude
    weight += amplitude
    frequency *= 2.03
    amplitude *= 0.5
  }
  return weight > 0 ? total / weight : 0.5
}

/** Organic connected billow mask: overlapping lobes, warped boundaries and multi-scale density. */
export function getSmokeTextureAlpha(u: number, v: number): number {
  if (!Number.isFinite(u) || !Number.isFinite(v)) return 0
  const x = (u - 0.5) * 2
  const y = (v - 0.5) * 2

  // Domain warping bends the cloud silhouette before the billows are combined.
  const warpX = (smokeFbm(u * 3.2 + 7.4, v * 3.2 - 1.8) - 0.5) * 0.72
    + (smokeFbm(u * 8.1 + 1.1, v * 8.1 + 6.2) - 0.5) * 0.22
  const warpY = (smokeFbm(u * 3.7 - 2.6, v * 3.7 + 4.9) - 0.5) * 0.62
    + (smokeFbm(u * 9.1 - 5.3, v * 9.1 - 3.7) - 0.5) * 0.20
  const wx = x + warpX
  const wy = y + warpY

  // Soft-union several offset ellipsoids. This avoids the single circular-disc
  // silhouette that made previous puffs read as rings or flat cotton balls.
  const ellipsoid = (cx: number, cy: number, rx: number, ry: number): number => {
    const dx = (wx - cx) / rx
    const dy = (wy - cy) / ry
    return Math.exp(-1.75 * (dx * dx + dy * dy))
  }
  const lobeValues = [
    ellipsoid(0.00, 0.02, 0.72, 0.66) * 0.94,
    ellipsoid(-0.38, -0.12, 0.43, 0.48) * 0.78,
    ellipsoid(0.34, 0.18, 0.48, 0.42) * 0.82,
    ellipsoid(-0.08, 0.42, 0.48, 0.34) * 0.72,
    ellipsoid(0.12, -0.43, 0.40, 0.32) * 0.66,
  ]
  // Probabilistic soft-union blends overlapping billows instead of selecting
  // only the strongest lobe; this removes the detached "cotton-ball" patches.
  let remainingTransparency = 1
  for (const lobe of lobeValues) {
    remainingTransparency *= 1 - Math.max(0, Math.min(0.88, lobe * 0.58))
  }
  const connectedDensity = 1 - remainingTransparency
  const broadNoise = smokeFbm(u * 3.4 + 2.7, v * 3.4 - 1.9)
  const fineNoise = smokeFbm(u * 10.7 + 4.1, v * 10.7 - 2.6)
  const wisps = smokeFbm(u * 18.3 - 3.4, v * 18.3 + 5.2)
  const noisyBoundary = 0.35 + (broadNoise - 0.5) * 0.25 + (fineNoise - 0.5) * 0.18
  const edge = Math.max(0, Math.min(1, (connectedDensity - noisyBoundary * 0.52) / 0.34))
  const softEdge = edge * edge * (3 - 2 * edge)
  const interior = 0.43 + broadNoise * 0.30 + fineNoise * 0.18 + wisps * 0.09
  return Math.max(0, Math.min(1, softEdge * interior))
}

/** Add per-puff point size and alpha attributes to Three.js PointsMaterial shaders. */
export function injectSmokeAttributes(vertexShader: string, fragmentShader: string): { vertexShader: string; fragmentShader: string } {
  if (!vertexShader.includes('#include <common>') || !vertexShader.includes('gl_PointSize = size;')) {
    throw new Error('Three.js smoke vertex shader is missing required point chunks.')
  }
  if (!fragmentShader.includes('#include <common>') || !fragmentShader.includes('#include <color_fragment>') || !fragmentShader.includes('#include <map_particle_fragment>')) {
    throw new Error('Three.js smoke fragment shader is missing required map or color chunks.')
  }
  return {
    vertexShader: vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSmokeSize;\nattribute float aSmokeOpacity;\nattribute float aSmokePhase;\nvarying float vSmokeOpacity;\nvarying float vSmokePhase;')
      .replace('gl_PointSize = size;', 'gl_PointSize = size * aSmokeSize;\n vSmokeOpacity = aSmokeOpacity;\n vSmokePhase = aSmokePhase;'),
    fragmentShader: fragmentShader
      .replace('#include <common>', `#include <common>
varying float vSmokeOpacity;
varying float vSmokePhase;
uniform float uSmokeTime;
float smokeHash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float smokeNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = smokeHash(i);
  float b = smokeHash(i + vec2(1.0, 0.0));
  float c = smokeHash(i + vec2(0.0, 1.0));
  float d = smokeHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float smokeFbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  for (int octave = 0; octave < 3; octave++) {
    value += smokeNoise(p) * amplitude;
    p = p * 2.03 + vec2(17.1, 9.2);
    amplitude *= 0.5;
  }
  return value / 0.875;
}`)
      .replace('#include <map_particle_fragment>', `#ifdef USE_MAP
  vec2 smokeUv = gl_PointCoord;
  float smokePhase = vSmokePhase + uSmokeTime * 0.22;
  vec2 flowUv = smokeUv * 3.2 + vec2(smokePhase * 0.17, -smokePhase * 0.11);
  float broadFlow = smokeFbm(flowUv);
  float fineFlow = smokeFbm(flowUv * 2.7 + vec2(5.3, 11.7));
  vec2 domainWarp = vec2(
    smokeFbm(flowUv + vec2(8.1, 2.4)),
    smokeFbm(flowUv + vec2(-3.7, 6.8))
  ) - 0.5;
  vec2 fineWarp = vec2(fineFlow - 0.5, broadFlow - 0.5);
  smokeUv += domainWarp * 0.105 + fineWarp * 0.032;
  diffuseColor *= texture2D(map, clamp(smokeUv, 0.001, 0.999));
#endif`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vSmokeOpacity;'),
  }
}


export type SmokeSpriteVisual = { scale: number; opacity: number }

/** A tiny tinted center puff that blooms briefly, then clears without heavy volume rendering. */
export function getSmokeSpriteVisual(age: number, life: number, baseScale: number): SmokeSpriteVisual {
  const safeLife = Number.isFinite(life) && life > 0 ? life : 0.6
  const safeAge = Number.isFinite(age) ? Math.max(0, age) : 0
  const safeBase = Number.isFinite(baseScale) ? Math.max(0.1, Math.min(8, baseScale)) : 2
  const progress = Math.min(1, safeAge / safeLife)
  const fadeIn = Math.min(1, safeAge / 0.035)
  const fadeOut = Math.pow(1 - progress, 1.7)
  return {
    scale: safeBase * (0.72 + 1.45 * progress),
    opacity: Math.max(0, Math.min(0.12, 0.10 * fadeIn * fadeOut)),
  }
}
