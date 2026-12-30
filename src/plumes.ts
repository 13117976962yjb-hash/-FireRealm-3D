import * as THREE from 'three'

/** 七彩祥云：每颗星拖出一束彩色烟丝，像羽毛一样在夜空里铺开。 */

export const PLUME_COLORS = ['#ff2d3c', '#ffb018', '#ffe23a', '#35c95a', '#2b8cff', '#9a55e8', '#ff5fa8', '#f4e2c0']
export const PLUME_LIFE = 5.6
const DRAG = 1.9
const FALL_SPEED = 0.85
const WIND = 0.55
const TAIL_SECONDS = 2.6
const TAIL_SEGMENTS = 10
const MAX_SHOWS = 2

export type Plume = {
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  delay: number
  color: number
  sparkle: boolean
  seed: number
}

/** 轨迹用公式直接算出：先快速冲开，再受阻力减速，随后缓缓下沉并随风偏移。 */
export function getPlumePoint(p: Plume, t: number, out: [number, number, number] = [0, 0, 0]) {
  const time = Math.max(0, t)
  const reach = (1 - Math.exp(-DRAG * time)) / DRAG
  const drift = time - reach
  out[0] = p.x + p.vx * reach + WIND * drift
  out[1] = p.y + p.vy * reach - FALL_SPEED * drift
  out[2] = p.z + p.vz * reach
  return out
}

/** 把若干小簇横向铺成一条带状的花海。 */
export function createPlumes(center: [number, number, number], count: number, width: number, random: () => number): Plume[] {
  const clusters = Math.max(1, Math.round(count / 9))
  const centers = Array.from({ length: clusters }, (_, i) => {
    const across = clusters === 1 ? 0 : i / (clusters - 1) - 0.5
    return {
      x: center[0] + across * width + (random() - 0.5) * width * 0.22,
      y: center[1] + (random() - 0.5) * 13 + Math.cos(across * Math.PI) * 1.6,
      z: center[2] + (random() - 0.5) * 5,
      delay: random() * 1.1,
      // 每一团云大小不同、偏向一种主色，看起来才不像等距排开的复制品。
      size: 0.6 + random() * 0.75,
      tint: Math.floor(random() * PLUME_COLORS.length) % PLUME_COLORS.length,
      lean: (random() - 0.5) * 3.5,
    }
  })
  return Array.from({ length: Math.max(0, Math.floor(count)) }, (_, i) => {
    const c = centers[i % clusters]
    const angle = random() * Math.PI * 2
    const speed = (3 + random() * 8) * c.size
    return {
      x: c.x, y: c.y, z: c.z,
      vx: Math.cos(angle) * speed + c.lean,
      vy: Math.sin(angle) * speed * 0.85 + 1.6,
      vz: (random() - 0.5) * 3,
      delay: c.delay + random() * 0.22,
      color: random() < 0.55 ? c.tint : Math.floor(random() * PLUME_COLORS.length) % PLUME_COLORS.length,
      sparkle: random() < 0.22,
      seed: random(),
    }
  })
}

const VERTEX = `
attribute vec4 aColor;
attribute float aSize;
uniform float uScale;
varying vec4 vColor;
void main() {
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(1.0, -mv.z);
  gl_Position = projectionMatrix * mv;
}`
const LINE_FRAGMENT = `
varying vec4 vColor;
void main() { gl_FragColor = vColor;
  #include <colorspace_fragment>
}`
const PUFF_FRAGMENT = `
varying vec4 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  // 柔和的高斯边缘：读起来是发光的烟，而不是纸片。
  float a = vColor.a * exp(-d * d * 3.2) * (1.0 - smoothstep(0.75, 1.0, d));
  if (a < 0.004) discard;
  gl_FragColor = vec4(vColor.rgb, a);
  #include <colorspace_fragment>
}`

type Show = { plumes: Plume[]; age: number; strands: number; lines: THREE.LineSegments; puffs: THREE.Points; sparks: THREE.Points }

export function createPlumeSystem(scene: THREE.Scene) {
  const shows: Show[] = []
  const uniforms = { uScale: { value: 600 } }
  const colors = PLUME_COLORS.map(hex => new THREE.Color(hex))
  const cream = new THREE.Color('#ffe9c4')

  const material = (fragmentShader: string, blending: THREE.Blending = THREE.NormalBlending) =>
    new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader, transparent: true, depthWrite: false, blending })

  function geometry(vertices: number) {
    const g = new THREE.BufferGeometry()
    for (const [name, size] of [['position', 3], ['aColor', 4], ['aSize', 1]] as const) {
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(vertices * size), size).setUsage(THREE.DynamicDrawUsage))
    }
    return g
  }

  function remove(show: Show) {
    for (const object of [show.lines, show.puffs, show.sparks]) {
      scene.remove(object)
      object.geometry.dispose()
      ;(object.material as THREE.Material).dispose()
    }
  }

  function launch(center: THREE.Vector3, count: number, width: number, strands: number, random: () => number) {
    const plumes = createPlumes([center.x, center.y, center.z], count, width, random)
    const lines = new THREE.LineSegments(geometry(count * strands * TAIL_SEGMENTS * 2), material(LINE_FRAGMENT, THREE.AdditiveBlending))
    const puffs = new THREE.Points(geometry(count * (TAIL_SEGMENTS + 1)), material(PUFF_FRAGMENT, THREE.AdditiveBlending))
    const sparks = new THREE.Points(geometry(count * 8), material(PUFF_FRAGMENT, THREE.AdditiveBlending))
    ;[puffs, lines, sparks].forEach((object, i) => {
      object.frustumCulled = false
      object.renderOrder = 5 + i
      scene.add(object)
    })
    shows.push({ plumes, age: 0, strands, lines, puffs, sparks })
    while (shows.length > MAX_SHOWS) remove(shows.shift()!)
  }

  const point: [number, number, number] = [0, 0, 0]
  const path = Array.from({ length: TAIL_SEGMENTS + 1 }, () => [0, 0, 0, 0, 0] as number[])

  function write(show: Show) {
    const attributes = (object: THREE.Line | THREE.Points) => ['position', 'aColor', 'aSize'].map(name => object.geometry.getAttribute(name) as THREE.BufferAttribute)
    const [linePos, lineColor] = attributes(show.lines)
    const [puffPos, puffColor, puffSize] = attributes(show.puffs)
    const [sparkPos, sparkColor, sparkSize] = attributes(show.sparks)
    let l = 0
    let p = 0
    let s = 0
    for (const plume of show.plumes) {
      const t = show.age - plume.delay
      const fade = t <= 0 ? 0 : Math.min(1, t * 5) * Math.min(1, Math.max(0, (PLUME_LIFE - t) / 2.2))
      const color = colors[plume.color]
      const span = Math.min(Math.max(0, t), TAIL_SECONDS)
      // 路径点：位置，外加屏幕平面内垂直于运动方向的单位向量。
      for (let j = 0; j <= TAIL_SEGMENTS; j++) {
        getPlumePoint(plume, t - (j / TAIL_SEGMENTS) * span, point)
        path[j][0] = point[0]; path[j][1] = point[1]; path[j][2] = point[2]
      }
      for (let j = 0; j <= TAIL_SEGMENTS; j++) {
        const a = path[Math.max(0, j - 1)]
        const b = path[Math.min(TAIL_SEGMENTS, j + 1)]
        const length = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1
        path[j][3] = -(a[1] - b[1]) / length
        path[j][4] = (a[0] - b[0]) / length
      }
      const spread = 0.4 + Math.min(1, Math.max(0, t) / 1.4) * (1 + plume.seed * 0.8)
      for (let k = 0; k < show.strands; k++) {
        const lane = k / Math.max(1, show.strands - 1) - 0.5
        const wiggle = Math.sin(plume.seed * 90 + k * 2.4)
        // 每根烟丝长短不一、略有抖动，边缘才会像羽毛一样散开。
        const reachLimit = 0.55 + 0.45 * Math.abs(Math.sin(plume.seed * 57 + k * 5.1))
        for (let j = 0; j < TAIL_SEGMENTS; j++) {
          for (let end = 0; end < 2; end++) {
            const n = j + end
            const u = n / TAIL_SEGMENTS
            const fray = Math.sin(plume.seed * 31 + k * 7.3) * 0.28 * u * u
            // 气流把烟丝越往后吹得越弯，并随时间缓缓翻卷。
            const curl = Math.sin(u * 5.5 + plume.seed * 40 + k * 0.45 + show.age * 1.1) * 0.55 * u
            const off = (lane * 1.25 + wiggle * 0.12 + fray + curl) * spread * Math.pow(u, 0.75)
            linePos.setXYZ(l, path[n][0] + path[n][3] * off, path[n][1] + path[n][4] * off - u * u * 0.35 * (1 + wiggle * 0.5), path[n][2])
            // 靠近星头处偏奶白，向后逐渐转为本色并淡出。
            const warm = Math.max(0, 1 - u * 5) * 0.7
            lineColor.setXYZW(l, color.r + (cream.r - color.r) * warm, color.g + (cream.g - color.g) * warm, color.b + (cream.b - color.b) * warm, fade * 0.42 * Math.max(0, 1 - (u / reachLimit) ** 2) * (0.55 + 0.45 * Math.abs(wiggle)))
            l++
          }
        }
      }
      for (let j = 0; j <= TAIL_SEGMENTS; j++) {
        const u = j / TAIL_SEGMENTS
        const head = j === 0 ? 1 : 0
        const mix = head ? 0.75 : 0
        puffPos.setXYZ(p, path[j][0], path[j][1] - u * u * 0.35, path[j][2])
        puffColor.setXYZW(p, color.r + (cream.r - color.r) * mix, color.g + (cream.g - color.g) * mix, color.b + (cream.b - color.b) * mix, fade * (head ? 0.45 : 0.065 * (1 - u * 0.8)))
        puffSize.setX(p, head ? 0.8 : 1.3 + spread * u * 2.6)
        p++
      }
      for (let k = 0; k < 8; k++) {
        const phase = plume.seed * 40 + k * 1.7
        const flicker = Math.max(0, Math.sin(show.age * (13 + k) + phase * 3))
        const lit = plume.sparkle && t > 0.25 ? fade * flicker : 0
        sparkPos.setXYZ(s, path[0][0] + Math.sin(phase) * 0.9 * spread, path[0][1] + Math.cos(phase * 1.3) * 0.75 * spread, path[0][2])
        sparkColor.setXYZW(s, 3, 2.7, 2.1, lit)
        sparkSize.setX(s, k === 0 ? 0.55 : 0.16)
        s++
      }
    }
    for (const attribute of [linePos, lineColor, puffPos, puffColor, puffSize, sparkPos, sparkColor, sparkSize]) attribute.needsUpdate = true
  }

  return {
    launch,
    step(dt: number) { for (const show of shows) show.age += dt },
    /** 每帧渲染前调用一次；pointScale 为画布像素高度换算出的点大小系数。 */
    render(pointScale: number) {
      uniforms.uScale.value = pointScale
      for (let i = shows.length - 1; i >= 0; i--) {
        const show = shows[i]
        if (show.plumes.every(plume => show.age - plume.delay > PLUME_LIFE)) {
          remove(show)
          shows.splice(i, 1)
        } else write(show)
      }
    },
    get count() { return shows.reduce((sum, show) => sum + show.plumes.length, 0) },
    clear() { for (const show of shows) remove(show); shows.length = 0 },
  }
}
