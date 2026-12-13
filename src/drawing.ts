export type DrawingPoint = [number, number]

/** Evenly distributes samples by path length so fast and slow pointer movement
 * produces the same outline density. Input coordinates are expected in [-1, 1]. */
export function resamplePolyline(points: DrawingPoint[], sampleCount: number): DrawingPoint[] {
  const count = Number.isFinite(sampleCount) ? Math.max(0, Math.floor(sampleCount)) : 0
  if (count === 0 || points.length === 0) return []
  const clean = points.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
  if (clean.length === 0) return []
  if (clean.length === 1) return Array.from({ length: count }, () => [clean[0][0], clean[0][1]])

  const cumulative = [0]
  for (let i = 1; i < clean.length; i++) {
    const distance = Math.hypot(clean[i][0] - clean[i - 1][0], clean[i][1] - clean[i - 1][1])
    cumulative.push(cumulative[i - 1] + distance)
  }
  const total = cumulative[cumulative.length - 1]
  if (total <= 1e-9) return Array.from({ length: count }, () => [clean[0][0], clean[0][1]])
  if (count === 1) return [[clean[0][0], clean[0][1]]]

  const result: DrawingPoint[] = []
  let segment = 1
  for (let i = 0; i < count; i++) {
    const target = (i / (count - 1)) * total
    while (segment < cumulative.length - 1 && cumulative[segment] < target) segment++
    const startDistance = cumulative[segment - 1]
    const segmentLength = cumulative[segment] - startDistance
    const t = segmentLength <= 1e-9 ? 0 : (target - startDistance) / segmentLength
    const a = clean[segment - 1]
    const b = clean[segment]
    result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
  }
  return result
}


export type DrawingStroke = DrawingPoint[]

/** Samples independent strokes by arc length. Each non-empty stroke receives
 * at least two points when the particle budget permits; strokes are never joined. */
export function resampleStrokes(strokes: DrawingStroke[], sampleCount: number): DrawingPoint[] {
  const valid = strokes
    .map(stroke => stroke.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y)))
    .filter(stroke => stroke.length > 0)
  const count = Number.isFinite(sampleCount) ? Math.max(0, Math.floor(sampleCount)) : 0
  if (!count || !valid.length) return []
  const lengths = valid.map(stroke => stroke.slice(1).reduce((sum, point, index) =>
    sum + Math.hypot(point[0] - stroke[index][0], point[1] - stroke[index][1]), 0))
  const eligible = valid.map((stroke, index) => ({ stroke, length: lengths[index] }))
    .filter(item => item.length > 1e-9 || item.stroke.length === 1)
  if (!eligible.length) return []
  const usable = eligible.slice(0, Math.max(1, Math.floor(count / 2)))
  const allocations = usable.map(() => 2)
  let remaining = Math.max(0, count - allocations.length * 2)
  const totalLength = usable.reduce((sum, item) => sum + Math.max(item.length, 0.001), 0)
  const fractions = usable.map(item => remaining * Math.max(item.length, 0.001) / totalLength)
  fractions.forEach((value, index) => {
    const whole = Math.floor(value)
    allocations[index] += whole
    remaining -= whole
  })
  const order = fractions.map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction)
  for (let i = 0; i < remaining; i++) allocations[order[i % order.length].index]++
  return usable.flatMap((item, index) => resamplePolyline(item.stroke, allocations[index]))
}
