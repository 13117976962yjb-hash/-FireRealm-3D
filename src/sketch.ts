/** “画烟花”模式的纯计算：把屏幕上的笔画换算成星点，以及让星点停在指定半径所需的初速度。 */
import { Vector3 } from 'three'
import { resampleStrokes, type DrawingPoint } from './drawing'
import { stepParticle } from './physics'

export const RAINBOW = 'rainbow'

export type SketchStroke = { color: string; points: DrawingPoint[] }
/** x/y 是相对图案中心、除以半径后的坐标，向上为正。 */
export type SketchStar = { x: number; y: number; color: string }
export type Sketch = { stars: SketchStar[]; centerX: number; centerY: number; radius: number }

const length = (points: DrawingPoint[]) =>
  points.reduce((sum, p, i) => i ? sum + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0, 0)

function hslToHex(hue: number): string {
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12
    const value = 0.62 - 0.38 * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(value * 255).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

/** 只点一下也能放：换成一个小圆圈。 */
function asPath(points: DrawingPoint[]): DrawingPoint[] {
  if (length(points) > 6) return points
  const [x, y] = points[0]
  return Array.from({ length: 17 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2
    return [x + Math.cos(a) * 10, y + Math.sin(a) * 10] as DrawingPoint
  })
}

/** 输入为屏幕像素坐标；星点数量按笔画长度分配。 */
export function buildSketch(strokes: SketchStroke[], starCount: number): Sketch | null {
  const paths = strokes.filter(s => s.points.length > 0).map(s => ({ color: s.color, points: asPath(s.points) }))
  if (!paths.length || !(starCount >= 2)) return null
  const all = paths.flatMap(p => p.points)
  const xs = all.map(p => p[0])
  const ys = all.map(p => p[1])
  const centerX = (Math.min(...xs) + Math.max(...xs)) / 2
  const centerY = (Math.min(...ys) + Math.max(...ys)) / 2
  const radius = Math.max(1, ...all.map(p => Math.hypot(p[0] - centerX, p[1] - centerY)))
  const total = paths.reduce((sum, p) => sum + length(p.points), 0)
<<<<<<< HEAD
  const stars = paths.flatMap(path => {
    const count = Math.max(2, Math.round(starCount * length(path.points) / total))
=======
  // A requested star budget is a hard ceiling. Give every stroke one sample
  // first, then distribute the remaining samples by path length (largest remainder).
  // If there are more strokes than stars, reject rather than silently exceed the
  // device particle budget or omit arbitrary parts of the user's drawing.
  if (paths.length > Math.floor(starCount)) return null
  const weights = paths.map(path => length(path.points))
  const remaining = Math.floor(starCount) - paths.length
  const shares = weights.map(weight => total > 0 ? remaining * weight / total : remaining / paths.length)
  const counts = shares.map(share => 1 + Math.floor(share))
  let unassigned = Math.floor(starCount) - counts.reduce((sum, count) => sum + count, 0)
  const order = shares.map((share, index) => ({ index, fraction: share - Math.floor(share) }))
    .sort((a, b) => b.fraction - a.fraction)
  for (let i = 0; i < unassigned; i++) counts[order[i].index]++
  const stars = paths.flatMap((path, pathIndex) => {
    const count = counts[pathIndex]
>>>>>>> origin/main
    const sampled = resampleStrokes([path.points], count)
    return sampled.map(([px, py], i) => ({
      x: (px - centerX) / radius,
      y: (centerY - py) / radius,
      color: path.color === RAINBOW ? hslToHex((i / sampled.length) * 360) : path.color,
    }))
  })
  return { stars, centerX, centerY, radius }
}

/** 星点在展开时间内（不计重力）能飞出的距离。 */
export function getTravelDistance(speed: number, seconds = 1.4): number {
  const position = new Vector3()
  const velocity = new Vector3(speed, 0, 0)
  for (let t = 0; t < seconds; t += 1 / 60) stepParticle(position, velocity, 1 / 60, 0)
  return position.x
}

/** 空气阻力随速度增大，逐颗反推初速度，图案才不会变形。 */
export function getSpeedForDistance(distance: number): number {
  let low = 0
  let high = 80
  for (let i = 0; i < 18; i++) {
    const mid = (low + high) / 2
    if (getTravelDistance(mid) < distance) low = mid
    else high = mid
  }
  return (low + high) / 2
}
