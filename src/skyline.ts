import * as THREE from 'three'
import { createSeededRandom } from './seeded-random'

export const SKYLINE_WIDTH = 1024
export const SKYLINE_HEIGHT = 128
/** 纹理横向覆盖的长度（以屏幕高度为单位），超出后重复。 */
export const SKYLINE_SPAN = 2
/** 纹理纵向覆盖的高度（以屏幕高度为单位）。 */
export const SKYLINE_RISE = 0.14

/**
 * 城市剪影只在启动时画一次：R 远楼、G 近楼、B 远处灯光、A 近处灯光。
 * 着色器每个像素只读一次纹理，比逐像素计算楼群省得多，楼型也能更丰富。
 */
export function createSkylineData(random: () => number) {
  const data = new Uint8Array(SKYLINE_WIDTH * SKYLINE_HEIGHT * 4)
  const perUnit = SKYLINE_WIDTH / SKYLINE_SPAN
  const perRise = SKYLINE_HEIGHT / SKYLINE_RISE
  const set = (x: number, y: number, channel: number, value: number) => {
    if (y < 0 || y >= SKYLINE_HEIGHT) return
    const column = ((x % SKYLINE_WIDTH) + SKYLINE_WIDTH) % SKYLINE_WIDTH
    data[(y * SKYLINE_WIDTH + column) * 4 + channel] = value
  }
  /** 从地面起画一块实心矩形；近楼会盖掉身后的灯光。 */
  const block = (left: number, width: number, top: number, layer: 0 | 1) => {
    for (let x = left; x < left + width; x++) {
      for (let y = 0; y < top; y++) {
        set(x, y, layer, 255)
        set(x, y, layer + 2, 0)
      }
    }
  }
  const windows = (left: number, width: number, top: number, layer: 0 | 1, chance: number) => {
    for (let x = left + 2; x < left + width - 3; x += 5) {
      for (let y = 3; y < top - 4; y += 5) {
        if (random() > chance) continue
        const light = 130 + Math.floor(random() * 125)
        for (let dx = 0; dx < 2; dx++) for (let dy = 0; dy < 2; dy++) set(x + dx, y + dy, layer + 2, light)
      }
    }
  }
  const city = (layer: 0 | 1, minTop: number, extra: number, minWidth: number, extraWidth: number) => {
    for (let left = 0; left < SKYLINE_WIDTH;) {
      const width = Math.round((minWidth + random() * extraWidth) * perUnit)
      const top = Math.round((minTop + random() ** 2 * extra) * perRise)
      block(left, width, top, layer)
      const shape = random()
      if (shape < 0.22) {
        // 退台高楼：上面再收一层。
        const inset = Math.round(width * 0.22)
        const upper = Math.round(top + extra * perRise * 0.25)
        block(left + inset, width - inset * 2, upper, layer)
        windows(left + inset, width - inset * 2, upper, layer, 0.14)
      } else if (shape < 0.36) {
        // 楼顶天线。
        block(left + Math.floor(width / 2), 2, top + 8 + Math.floor(random() * 10), layer)
      } else if (shape < 0.46) {
        // 斜屋顶。
        for (let x = 0; x < width; x++) block(left + x, 1, top + Math.round((x / width) * 9), layer)
      }
      windows(left, width, top, layer, 0.07 + random() * 0.24)
      // 偶尔留一点缺口，轮廓才不会连成一堵墙。
      left += width + (random() < 0.25 ? Math.round(random() * 8) : 0)
    }
  }
  city(0, 0.022, 0.062, 0.018, 0.028)
  city(1, 0.007, 0.046, 0.03, 0.055)
  // 地标电视塔：放在手机竖屏也看得到的位置。
  const tower = Math.round(0.37 * perUnit)
  const height = Math.round(0.118 * perRise)
  for (let y = 0; y < height; y++) {
    const half = y < height * 0.7 ? Math.max(1, Math.round(5 * (1 - y / (height * 0.7)) ** 1.6)) : 1
    for (let x = -half; x <= half; x++) set(tower + x, y, 1, 255)
  }
  for (const [at, radius] of [[0.62, 6], [0.76, 3]] as const) {
    const middle = Math.round(height * at)
    for (let x = -radius; x <= radius; x++) {
      for (let y = -3; y <= 3; y++) {
        if ((x / radius) ** 2 + (y / 3.5) ** 2 > 1) continue
        set(tower + x, middle + y, 1, 255)
        set(tower + x, middle + y, 3, y === 0 && (x + radius) % 3 === 0 ? 235 : 0)
      }
    }
  }
  set(tower, height, 3, 255)
  set(tower, height, 1, 255)
  return data
}

export function createSkylineTexture() {
  const texture = new THREE.DataTexture(createSkylineData(createSeededRandom('fire-realm:city')), SKYLINE_WIDTH, SKYLINE_HEIGHT, THREE.RGBAFormat)
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.magFilter = texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}
