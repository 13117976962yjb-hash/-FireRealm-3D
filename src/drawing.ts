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

  const paths = valid.map((stroke, index) => {
    const closed = stroke.length >= 4 &&
      Math.hypot(stroke[0][0] - stroke[stroke.length - 1][0], stroke[0][1] - stroke[stroke.length - 1][1]) <= 1e-6
    const points = closed ? stroke.slice(0, -1) : stroke
    let length = 0
    for (let i = 1; i < points.length; i++) {
      length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
    }
    if (closed && points.length > 1) {
      length += Math.hypot(points[0][0] - points[points.length - 1][0], points[0][1] - points[points.length - 1][1])
    }
    return { stroke, points, closed, length, index, minimum: closed ? 3 : 2 }
  }).filter(path => path.length > 1e-9 && path.points.length >= 2)

  if (!paths.length) return []
  // Closed contours need three distinct samples; two samples on a closed path
  // collapse to the same point and turn circles/hearts/stars into a dot.
  const ordered = paths.slice().sort((a, b) => b.length - a.length || a.index - b.index)
  const usable: typeof paths = []
  let minimumCost = 0
  for (const path of ordered) {
    if (minimumCost + path.minimum > count) continue
    usable.push(path)
    minimumCost += path.minimum
  }
  if (!usable.length) return []

  const allocations = usable.map(path => path.minimum)
  let remaining = count - minimumCost
  const totalLength = usable.reduce((sum, path) => sum + path.length, 0)
  // Blend equal per-stroke fairness with arc-length weighting. Pure length
  // weighting starves short but meaningful text strokes (dots, serifs,
  // punctuation) down to their minimum two points whenever one long outline
  // dominates the drawing.
  const shares = usable.map(path => remaining * (
    0.5 / usable.length + 0.5 * path.length / totalLength
  ))
  shares.forEach((share, index) => {
    const whole = Math.floor(share)
    allocations[index] += whole
    remaining -= whole
  })
  const remainderOrder = shares.map((share, index) => ({ index, fraction: share - Math.floor(share) }))
    .sort((a, b) => b.fraction - a.fraction || usable[a.index].index - usable[b.index].index)
  for (let i = 0; i < remaining; i++) allocations[remainderOrder[i % remainderOrder.length].index]++

  const sampleClosed = (points: DrawingPoint[], sampleCount: number): DrawingPoint[] => {
    const cumulative = [0]
    for (let i = 1; i <= points.length; i++) {
      const a = points[i - 1]
      const b = points[i % points.length]
      cumulative.push(cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]))
    }
    const perimeter = cumulative[cumulative.length - 1]
    const result: DrawingPoint[] = []
    let segment = 1
    for (let i = 0; i < sampleCount; i++) {
      const target = i / sampleCount * perimeter
      while (segment < cumulative.length - 1 && cumulative[segment] < target) segment++
      const a = points[segment - 1]
      const b = points[segment % points.length]
      const span = cumulative[segment] - cumulative[segment - 1]
      const t = span > 1e-9 ? (target - cumulative[segment - 1]) / span : 0
      result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
    }
    return result
  }

  return usable
    .slice()
    .sort((a, b) => a.index - b.index)
    .flatMap((path, index) => path.closed
      ? sampleClosed(path.points, allocations[usable.indexOf(path)])
      : resamplePolyline(path.stroke, allocations[usable.indexOf(path)]))
}


export type ImageTraceOptions = { threshold?: number; maxStrokes?: number; maxPoints?: number; foreground?: 'auto' | 'dark' | 'light' }

/** Converts a raster silhouette into closed, ordered boundary paths.
 * Alpha images use opacity; opaque images use the luminance threshold.
 * The result is geometric tracing, not semantic/photo recognition. */
export function extractImageStrokes(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: ImageTraceOptions = {},
): DrawingStroke[] {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      rgba.length < width * height * 4) return []
  const requestedThreshold = options.threshold ?? 210
  const requestedMaxStrokes = options.maxStrokes ?? 180
  const requestedMaxPoints = options.maxPoints ?? 2400
  const threshold = Number.isFinite(requestedThreshold) ? Math.max(0, Math.min(255, requestedThreshold)) : 210
  const maxStrokes = Number.isFinite(requestedMaxStrokes) ? Math.max(1, Math.floor(requestedMaxStrokes)) : 180
  const maxPoints = Number.isFinite(requestedMaxPoints) ? Math.max(4, Math.floor(requestedMaxPoints)) : 2400
  const contourLimit = Math.min(maxStrokes, Math.floor(maxPoints / 4))
  const hasTransparency = (() => {
    for (let i = 3; i < width * height * 4; i += 4) if (rgba[i] < 245) return true
    return false
  })()
  // For opaque artwork, infer foreground polarity from the image border.
  // A bright border usually means dark artwork; a dark border usually means light artwork.
  let borderLuminance = 0
  let borderSamples = 0
  if (!hasTransparency) {
    const sample = (x: number, y: number) => {
      const i = (y * width + x) * 4
      borderLuminance += 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]
      borderSamples++
    }
    for (let x = 0; x < width; x++) {
      sample(x, 0)
      if (height > 1) sample(x, height - 1)
    }
    for (let y = 1; y < height - 1; y++) {
      sample(0, y)
      if (width > 1) sample(width - 1, y)
    }
  }
  const inferredLightForeground = borderSamples > 0 && borderLuminance / borderSamples < 127
  const lightForeground = !hasTransparency && (options.foreground === 'light' ||
    (options.foreground !== 'dark' && inferredLightForeground))
  const mask = new Uint8Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const alpha = rgba[i + 3]
      const luminance = 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]
      const selected = hasTransparency
        ? alpha > 24
        : lightForeground ? luminance >= threshold : luminance <= threshold
      mask[y * width + x] = selected ? 1 : 0
    }
  }
  // Solid-color rasters have no usable background contrast; keep the artwork
  // rather than returning an empty trace by falling back to the opposite polarity.
  if (!hasTransparency && !mask.some(value => value === 1)) {
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const luminance = 0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]
      mask[y * width + x] = lightForeground ? luminance <= threshold ? 1 : 0 : luminance >= threshold ? 1 : 0
    }
  }

  type Edge = { ax: number; ay: number; bx: number; by: number; used: boolean }
  const edges: Edge[] = []
  const filled = (x: number, y: number) => x >= 0 && x < width && y >= 0 && y < height && mask[y * width + x] === 1
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!filled(x, y)) continue
    // Clockwise boundary edges around each selected pixel.
    if (!filled(x, y - 1)) edges.push({ ax: x, ay: y, bx: x + 1, by: y, used: false })
    if (!filled(x + 1, y)) edges.push({ ax: x + 1, ay: y, bx: x + 1, by: y + 1, used: false })
    if (!filled(x, y + 1)) edges.push({ ax: x + 1, ay: y + 1, bx: x, by: y + 1, used: false })
    if (!filled(x - 1, y)) edges.push({ ax: x, ay: y + 1, bx: x, by: y, used: false })
  }
  if (!edges.length) return []

  const key = (x: number, y: number) => y * (width + 1) + x
  const outgoing = new Map<number, number[]>()
  edges.forEach((edge, index) => {
    const k = key(edge.ax, edge.ay)
    const list = outgoing.get(k) ?? []
    list.push(index)
    outgoing.set(k, list)
  })
  const loops: DrawingPoint[][] = []
  for (let seed = 0; seed < edges.length; seed++) {
    if (edges[seed].used) continue
    const first = edges[seed]
    const points: DrawingPoint[] = [[first.ax, first.ay]]
    let current = seed
    let guard = 0
    while (guard++ <= edges.length + 1) {
      const edge = edges[current]
      if (edge.used) break
      edge.used = true
      points.push([edge.bx, edge.by])
      if (edge.bx === first.ax && edge.by === first.ay) break
      const candidates = (outgoing.get(key(edge.bx, edge.by)) ?? []).filter(index => !edges[index].used)
      if (!candidates.length) break
      // Keep the filled region on the same side of the contour at diagonal
      // contacts: prefer a right turn, then straight, left, and finally reverse.
      const direction = (item: Edge) => {
        const dx = item.bx - item.ax
        const dy = item.by - item.ay
        return dx === 1 ? 0 : dy === 1 ? 1 : dx === -1 ? 2 : 3
      }
      const incoming = direction(edge)
      const turnRank = (index: number) => {
        const turn = (direction(edges[index]) - incoming + 4) % 4
        return turn === 1 ? 0 : turn === 0 ? 1 : turn === 3 ? 2 : 3
      }
      candidates.sort((a, b) => turnRank(a) - turnRank(b))
      current = candidates[0]
    }
    if (points.length >= 4 && points[0][0] === points[points.length - 1][0] &&
        points[0][1] === points[points.length - 1][1]) loops.push(points)
  }
  if (!loops.length) return []

  // Rank contours by enclosed area first, then perimeter, so substantial
  // artwork wins a tight contour budget over long thin scratches. Do not apply
  // an absolute size cutoff here:
  // small intentional marks (dots, stars, punctuation) must remain traceable
  // when the caller has enough contour/point budget to keep them.
  const rankedLoops = loops
    .map((loop, index) => {
      let perimeter = 0
      let signedArea2 = 0
      for (let i = 1; i < loop.length; i++) {
        const a = loop[i - 1]
        const b = loop[i]
        perimeter += Math.hypot(b[0] - a[0], b[1] - a[1])
        signedArea2 += a[0] * b[1] - b[0] * a[1]
      }
      // Enclosed pixel area is a better first-order signal of a meaningful
      // silhouette than perimeter alone: a long one-pixel scratch can have a
      // larger perimeter than a compact subject. Perimeter breaks equal-area
      // ties, retaining useful detail such as punctuation and small marks.
      return { loop, index, area: Math.abs(signedArea2) * 0.5, perimeter }
    })
    .sort((a, b) => b.area - a.area || b.perimeter - a.perimeter || a.index - b.index)
    .slice(0, contourLimit)
    .sort((a, b) => a.index - b.index)
    .map(item => item.loop)
  if (!rankedLoops.length) return []

  // Gently soften pixel stair-steps without collapsing corners: each edge
  // contributes two points close to its endpoints (15% / 85%).
  const softenedLoops = rankedLoops.map(loop => {
    const ring = loop.slice(0, -1)
    const softened: DrawingPoint[] = []
    for (let index = 0; index < ring.length; index++) {
      const a = ring[index]
      const b = ring[(index + 1) % ring.length]
      softened.push([a[0] * 0.85 + b[0] * 0.15, a[1] * 0.85 + b[1] * 0.15])
      softened.push([a[0] * 0.15 + b[0] * 0.85, a[1] * 0.15 + b[1] * 0.85])
    }
    softened.push(softened[0])
    return softened
  })

  // Reserve four points per contour (three distinct points plus closure)
  // before distributing the remaining budget by perimeter length.
  const selectedLoops = softenedLoops.slice(0, contourLimit)
  if (!selectedLoops.length) return []
  const allocations = selectedLoops.map(() => 4)
  let remaining = maxPoints - allocations.length * 4
  const lengths = selectedLoops.map(loop => loop.length - 1)
  const totalLength = lengths.reduce((sum, length) => sum + length, 0)
  if (remaining > 0 && totalLength > 0) {
    const shares = lengths.map(length => remaining * length / totalLength)
    shares.forEach((share, index) => {
      const whole = Math.floor(share)
      allocations[index] += whole
      remaining -= whole
    })
    const fractions = shares.map((share, index) => ({ index, fraction: share - Math.floor(share) }))
      .sort((a, b) => b.fraction - a.fraction)
    for (let index = 0; index < remaining; index++) allocations[fractions[index % fractions.length].index]++
  }

  const scale = 2 / Math.max(width, height)
  const cx = width / 2
  const cy = height / 2
  const result: DrawingStroke[] = []
  selectedLoops.forEach((loop, loopIndex) => {
    const perimeterPoints = loop.length - 1
    const distinctCount = Math.min(perimeterPoints, allocations[loopIndex] - 1)
    if (distinctCount < 3) return
    const sampled: DrawingPoint[] = []
    for (let index = 0; index < distinctCount; index++) {
      const sourceIndex = Math.floor(index * perimeterPoints / distinctCount)
      sampled.push(loop[sourceIndex])
    }
    sampled.push(sampled[0])
    result.push(sampled.map(([x, y]) => [(x - cx) * scale, (cy - y) * scale]))
  })
  return result
}


/** Build rotated and optional mirrored copies of one freehand stroke. */
export function createSymmetricStrokes(
  stroke: DrawingStroke,
  segments = 1,
  mirror = false,
): DrawingStroke[] {
  const valid = stroke.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
  if (valid.length < 2) return []
  const allowed = [1, 2, 4, 6, 8]
  const safeSegments = allowed.includes(segments) ? segments : 1
  const result: DrawingStroke[] = []
  for (let index = 0; index < safeSegments; index++) {
    const angle = (Math.PI * 2 * index) / safeSegments
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const rotate = (point: DrawingPoint, mirrored: boolean): DrawingPoint => {
      const x = mirrored ? -point[0] : point[0]
      const y = point[1]
      return [
        Math.max(-1, Math.min(1, x * cos - y * sin)),
        Math.max(-1, Math.min(1, x * sin + y * cos)),
      ]
    }
    result.push(valid.map(point => rotate(point, false)))
    if (mirror) result.push(valid.map(point => rotate(point, true)))
  }
  return result
}

/** Apply a light three-point smoothing pass while preserving the stroke endpoints. */
export function smoothDrawingStroke(stroke: DrawingStroke, strength = 0.22): DrawingStroke {
  if (stroke.length < 3) return stroke.map(([x, y]) => [x, y])
  const amount = Number.isFinite(strength) ? Math.max(0, Math.min(0.45, strength)) : 0.22
  if (amount === 0) return stroke.map(([x, y]) => [x, y])
  const result: DrawingStroke = [[stroke[0][0], stroke[0][1]]]
  for (let index = 1; index < stroke.length - 1; index++) {
    const previous = stroke[index - 1]
    const current = stroke[index]
    const next = stroke[index + 1]
    result.push([
      previous[0] * amount + current[0] * (1 - 2 * amount) + next[0] * amount,
      previous[1] * amount + current[1] * (1 - 2 * amount) + next[1] * amount,
    ])
  }
  const last = stroke[stroke.length - 1]
  result.push([last[0], last[1]])
  return result
}


/** Erase portions of vector strokes around a brush point, splitting surviving segments. */
export function eraseDrawingAtPoint(strokes: DrawingStroke[], point: DrawingPoint, radius = 0.055): DrawingStroke[] {
  if (!point.every(Number.isFinite) || !Number.isFinite(radius) || radius <= 0) return strokes.map(stroke => stroke.map(([x,y]) => [x,y]))
  const r = Math.min(0.5, Math.max(0.005, radius))
  const distanceToSegment = (p: DrawingPoint, a: DrawingPoint, b: DrawingPoint) => {
    const dx=b[0]-a[0], dy=b[1]-a[1], len=dx*dx+dy*dy
    const t=len>1e-12?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/len)):0
    return Math.hypot(p[0]-(a[0]+t*dx),p[1]-(a[1]+t*dy))
  }
  const result: DrawingStroke[]=[]
  for(const stroke of strokes){
    if(stroke.length<2) continue
    const erased=new Array<boolean>(stroke.length).fill(false)
    for(let i=0;i<stroke.length;i++){
      if(Math.hypot(stroke[i][0]-point[0],stroke[i][1]-point[1])<=r) erased[i]=true
      if(i>0&&distanceToSegment(point,stroke[i-1],stroke[i])<=r){erased[i-1]=true;erased[i]=true}
    }
    let segment: DrawingStroke=[]
    for(let i=0;i<stroke.length;i++){
      if(erased[i]){if(segment.length>=2)result.push(segment);segment=[]}
      else segment.push([stroke[i][0],stroke[i][1]])
    }
    if(segment.length>=2)result.push(segment)
  }
  return result
}

/** Transform all strokes around their collective center without joining them. */
export function transformDrawing(strokes: DrawingStroke[], options: {rotation?:number;scale?:number;mirrorX?:boolean;mirrorY?:boolean} = {}): DrawingStroke[] {
  const rotation=Number.isFinite(options.rotation)?options.rotation!:0
  const scale=Number.isFinite(options.scale)?Math.max(0.1,Math.min(3,options.scale!)):1
  const cos=Math.cos(rotation),sin=Math.sin(rotation)
  const points=strokes.flat().filter(([x,y])=>Number.isFinite(x)&&Number.isFinite(y))
  if(!points.length)return []
  const minX=Math.min(...points.map(p=>p[0])),maxX=Math.max(...points.map(p=>p[0]))
  const minY=Math.min(...points.map(p=>p[1])),maxY=Math.max(...points.map(p=>p[1]))
  const cx=(minX+maxX)/2,cy=(minY+maxY)/2
  return strokes.map(stroke=>stroke.map(([x,y])=>{
    let dx=x-cx,dy=y-cy
    if(options.mirrorX)dx=-dx
    if(options.mirrorY)dy=-dy
    const rx=(dx*cos-dy*sin)*scale,ry=(dx*sin+dy*cos)*scale
    return [Math.max(-1,Math.min(1,cx+rx)),Math.max(-1,Math.min(1,cy+ry))] as DrawingPoint
  })).filter(stroke=>stroke.length>=2)
}


export type DrawingStamp = 'heart' | 'star' | 'circle' | 'flower'

/** Create a closed geometric stamp centered at a normalized canvas position. */
export function createDrawingStamp(type: DrawingStamp, center: DrawingPoint, size = 0.18): DrawingStroke[] {
  if (!center.every(Number.isFinite)) return []
  const radius = Number.isFinite(size) ? Math.max(0.025, Math.min(0.6, size)) : 0.18
  const points: DrawingPoint[] = []
  if (type === 'heart') {
    for (let i = 0; i <= 48; i++) {
      const a = i / 48 * Math.PI * 2
      points.push([center[0] + 16 * Math.pow(Math.sin(a), 3) / 18 * radius,
        center[1] + (13*Math.cos(a)-5*Math.cos(2*a)-2*Math.cos(3*a)-Math.cos(4*a))/18*radius])
    }
  } else {
    const count = type === 'circle' ? 48 : type === 'flower' ? 64 : 10
    for (let i = 0; i <= count; i++) {
      const a = i / count * Math.PI * 2 - Math.PI / 2
      let r = radius
      if (type === 'star') r *= i % 2 === 0 ? 1 : 0.43
      if (type === 'flower') r *= 0.68 + 0.32 * Math.cos(8 * a)
      points.push([center[0] + Math.cos(a)*r, center[1] + Math.sin(a)*r])
    }
  }
  const closed = points.map(([x,y]) => [Math.max(-1,Math.min(1,x)),Math.max(-1,Math.min(1,y))] as DrawingPoint)
  if (closed.length > 1) closed[closed.length - 1] = [closed[0][0], closed[0][1]]
  return [closed]
}


/** Fills the smallest closed contour containing a tap with independent scanline
 * strokes. The generated geometry is shared by the editor preview and the
 * existing custom-firework particle sampler, so filled regions survive launch. */
export function fillClosedDrawingAtPoint(
  strokes: DrawingStroke[],
  point: DrawingPoint,
  spacing = 0.035,
  maxLines = 240,
): DrawingStroke[] {
  if (!point.every(Number.isFinite) || !Number.isFinite(spacing) || !Number.isFinite(maxLines)) return []
  const step = Math.max(0.008, Math.min(0.15, spacing))
  const lineLimit = Math.max(1, Math.min(600, Math.floor(maxLines)))
  const pointOnSegment = (p: DrawingPoint, a: DrawingPoint, b: DrawingPoint) => {
    const dx = b[0] - a[0], dy = b[1] - a[1]
    const length2 = dx * dx + dy * dy
    const t = length2 > 1e-12 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2)) : 0
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)) <= 0.012
  }
  const candidates = strokes.map(stroke => {
    const clean = stroke.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    if (clean.length < 4 || Math.hypot(clean[0][0] - clean[clean.length - 1][0], clean[0][1] - clean[clean.length - 1][1]) > 0.06) return null
    const polygon = clean.slice(0, -1)
    if (polygon.length < 3) return null
    let area2 = 0
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length]
      area2 += a[0] * b[1] - b[0] * a[1]
    }
    const area = Math.abs(area2) * 0.5
    if (area < 0.0005) return null
    let inside = false
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
      const a = polygon[j], b = polygon[i]
      if (pointOnSegment(point, a, b)) { inside = true; break }
      if ((a[1] > point[1]) !== (b[1] > point[1]) &&
          point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside
    }
    if (!inside) return null
    return { polygon, area }
  }).filter((item): item is { polygon: DrawingStroke; area: number } => item !== null)
  if (!candidates.length) return []
  candidates.sort((a, b) => a.area - b.area)
  const polygon = candidates[0].polygon
  const minY = Math.min(...polygon.map(p => p[1]))
  const maxY = Math.max(...polygon.map(p => p[1]))
  const height = maxY - minY
  if (height < 0.008) return []
  const count = Math.min(lineLimit, Math.max(1, Math.floor(height / step)))
  const actualStep = height / count
  const result: DrawingStroke[] = []
  for (let line = 0; line < count; line++) {
    const y = minY + actualStep * (line + 0.5)
    const intersections: number[] = []
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length]
      if ((a[1] <= y && b[1] > y) || (b[1] <= y && a[1] > y)) {
        intersections.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]))
      }
    }
    intersections.sort((a, b) => a - b)
    for (let i = 0; i + 1 < intersections.length; i += 2) {
      const left = intersections[i], right = intersections[i + 1]
      if (right - left >= 0.012) result.push([[left, y], [right, y]])
    }
  }
  return result
}


/** Finds the closest stroke within a normalized hit radius; returns -1 on a miss. */
export function findDrawingStrokeAtPoint(strokes: DrawingStroke[], point: DrawingPoint, tolerance = 0.045): number {
  if (!point.every(Number.isFinite) || !Number.isFinite(tolerance) || tolerance <= 0) return -1
  const radius = Math.min(0.25, Math.max(0.005, tolerance))
  let bestIndex = -1
  let bestDistance = radius
  const distanceToSegment = (p: DrawingPoint, a: DrawingPoint, b: DrawingPoint) => {
    const dx = b[0] - a[0], dy = b[1] - a[1]
    const length2 = dx * dx + dy * dy
    const t = length2 > 1e-12 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2)) : 0
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
  }
  strokes.forEach((stroke, index) => {
    if (!stroke.length) return
    let distance = stroke.length === 1 ? Math.hypot(point[0] - stroke[0][0], point[1] - stroke[0][1]) : Infinity
    for (let i = 1; i < stroke.length; i++) {
      distance = Math.min(distance, distanceToSegment(point, stroke[i - 1], stroke[i]))
      if (distance <= 0.001) break
    }
    if (distance <= bestDistance) {
      bestDistance = distance
      bestIndex = index
    }
  })
  return bestIndex
}

/** Moves one stroke while preserving its shape and keeping its bounds on-canvas. */
export function moveDrawingStroke(stroke: DrawingStroke, delta: DrawingPoint): DrawingStroke {
  if (!delta.every(Number.isFinite) || !stroke.length || stroke.some(point => !point.every(Number.isFinite))) {
    return stroke.map(([x, y]) => [x, y])
  }
  const minX = Math.min(...stroke.map(p => p[0])), maxX = Math.max(...stroke.map(p => p[0]))
  const minY = Math.min(...stroke.map(p => p[1])), maxY = Math.max(...stroke.map(p => p[1]))
  const dx = Math.max(-1 - minX, Math.min(1 - maxX, delta[0]))
  const dy = Math.max(-1 - minY, Math.min(1 - maxY, delta[1]))
  return stroke.map(([x, y]) => [x + dx, y + dy])
}

/** Scales one stroke around its bounding-box center without distorting its proportions. */
export function scaleDrawingStroke(stroke: DrawingStroke, requestedScale: number): DrawingStroke {
  if (!Number.isFinite(requestedScale) || !stroke.length || stroke.some(point => !point.every(Number.isFinite))) {
    return stroke.map(([x, y]) => [x, y])
  }
  const minX = Math.min(...stroke.map(p => p[0])), maxX = Math.max(...stroke.map(p => p[0]))
  const minY = Math.min(...stroke.map(p => p[1])), maxY = Math.max(...stroke.map(p => p[1]))
  const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5
  const halfW = (maxX - minX) * 0.5, halfH = (maxY - minY) * 0.5
  const limitX = halfW > 1e-9 ? 1 / halfW : Infinity
  const limitY = halfH > 1e-9 ? 1 / halfH : Infinity
  const scale = Math.min(3, Math.max(0.1, requestedScale), limitX, limitY)
  return stroke.map(([x, y]) => [cx + (x - cx) * scale, cy + (y - cy) * scale])
}


/** Converts hand-drawn paths into centered, aspect-correct points for a custom burst. */
export function createCustomFireworkPoints(
  strokes: DrawingStroke[],
  sampleCount: number,
  aspectRatio = 1,
): DrawingPoint[] {
  if (!Number.isFinite(aspectRatio) || aspectRatio <= 0) return []
  const samples = resampleStrokes(strokes, sampleCount)
  if (!samples.length) return []
  const safeAspect = Math.max(0.35, Math.min(3, aspectRatio))
  const minX = Math.min(...samples.map(point => point[0]))
  const maxX = Math.max(...samples.map(point => point[0]))
  const minY = Math.min(...samples.map(point => point[1]))
  const maxY = Math.max(...samples.map(point => point[1]))
  const centerX = (minX + maxX) * 0.5
  const centerY = (minY + maxY) * 0.5
  const centered = samples.map(([x, y]) => [(x - centerX) * safeAspect, y - centerY] as DrawingPoint)
  const extent = Math.max(...centered.map(([x, y]) => Math.hypot(x, y)))
  if (!Number.isFinite(extent) || extent < 1e-6) return centered.map(() => [0, 0])
  return centered.map(([x, y]) => [x / extent, y / extent])
}
