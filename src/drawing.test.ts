import { describe, expect, it } from 'vitest'
import { createDrawingStamp, createSymmetricStrokes, eraseDrawingAtPoint, extractImageStrokes, resamplePolyline, resampleStrokes, createCustomFireworkPoints, smoothDrawingStroke, transformDrawing, type DrawingStroke } from './drawing'

describe('resamplePolyline', () => {
  it('returns the requested number of samples at equal path-length intervals', () => {
    const samples = resamplePolyline([[0, 0], [0.2, 0], [1, 0]], 5)
    expect(samples).toHaveLength(5)
    expect(samples.map(point => point[0])).toEqual([0, 0.25, 0.5, 0.75, 1])
  })

  it('handles empty, invalid, and single-point paths safely', () => {
    expect(resamplePolyline([], 4)).toEqual([])
    expect(resamplePolyline([[0, 0]], 3)).toEqual([[0, 0], [0, 0], [0, 0]])
    expect(resamplePolyline([[Number.NaN, 0], [1, 1]], 2)).toEqual([[1, 1], [1, 1]])
  })

  it('keeps both endpoints and does not emit non-finite coordinates', () => {
    const samples = resamplePolyline([[-1, -1], [0, 1], [1, -1]], 17)
    expect(samples[0]).toEqual([-1, -1])
    expect(samples.at(-1)).toEqual([1, -1])
    expect(samples.flat().every(Number.isFinite)).toBe(true)
  })
})


describe('resampleStrokes', () => {
  it('samples separate strokes without inserting bridge points', () => {
    const samples = resampleStrokes([[[0, 0], [1, 0]], [[10, 0], [11, 0]]], 8)
    expect(samples).toHaveLength(8)
    expect(samples.slice(0, 4).every(([x]) => x <= 1)).toBe(true)
    expect(samples.slice(4).every(([x]) => x >= 10)).toBe(true)
  })

  it('prioritizes longer contours when the particle budget cannot represent every stroke', () => {
    const samples = resampleStrokes([
      [[0, 0], [0.1, 0]],
      [[2, 0], [2.01, 0]],
      [[10, 0], [15, 0]],
    ], 4)
    expect(samples).toHaveLength(4)
    expect(samples.every(([x]) => x < 0.2 || x >= 10)).toBe(true)
    expect(samples.some(([x]) => x >= 10)).toBe(true)
  })

  it('keeps a closed contour geometrically distinct under a tight particle budget', () => {
    const circle: DrawingStroke = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 0]]
    const samples = resampleStrokes([circle], 3)
    expect(samples).toHaveLength(3)
    expect(new Set(samples.map(point => point.join(','))).size).toBe(3)
    expect(samples.some(([x, y]) => Math.hypot(x, y) > 0.9)).toBe(true)
  })

  it('preserves the shape and aspect ratio of closed custom artwork', () => {
    const rectangle: DrawingStroke = [[-1, -0.5], [1, -0.5], [1, 0.5], [-1, 0.5], [-1, -0.5]]
    const points = createCustomFireworkPoints([rectangle], 24, 1)
    expect(points).toHaveLength(24)
    expect(points.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y))).toBe(true)
    const xs = points.map(([x]) => x), ys = points.map(([, y]) => y)
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(Math.max(...ys) - Math.min(...ys))
  })

  it('handles empty strokes and invalid coordinates', () => {
    expect(resampleStrokes([[], [[Number.NaN, 0]]], 12)).toEqual([])
    expect(resampleStrokes([[[0, 0], [1, 0]]], 0)).toEqual([])
  })

  it('preserves short strokes when the particle budget allows', () => {
    const samples = resampleStrokes([[[0, 0], [1, 0]], [[5, 5], [5, 6]]], 10)
    expect(samples[0]).toEqual([0, 0])
    expect(samples[4]).toEqual([1, 0])
    expect(samples[5]).toEqual([5, 5])
    expect(samples[9]).toEqual([5, 6])
  })

  it('does not starve short text-like strokes behind one long outline', () => {
    const samples = resampleStrokes([
      [[0, 0], [10, 0]],
      [[20, 0], [20.1, 0]],
      [[30, 0], [30.1, 0]],
    ], 12)
    const counts = [
      samples.filter(([x]) => x < 15).length,
      samples.filter(([x]) => x >= 15 && x < 25).length,
      samples.filter(([x]) => x >= 25).length,
    ]
    expect(counts.every(count => count >= 3)).toBe(true)
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(12)
  })
})


describe('extractImageStrokes', () => {
  it('extracts dark runs from a light background as independent strokes', () => {
    const pixels = new Uint8ClampedArray(4 * 3 * 4).fill(255)
    for (const x of [1, 2]) {
      const i = (1 * 4 + x) * 4
      pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255
    }
    const strokes = extractImageStrokes(pixels, 4, 3, {})
    expect(strokes).toHaveLength(1)
    expect(strokes[0].length).toBeGreaterThanOrEqual(4)
    expect(strokes[0][0][0]).toBeLessThan(strokes[0][1][0])
  })

  it('uses alpha for transparent images and ignores transparent RGB data', () => {
    const pixels = new Uint8ClampedArray(3 * 2 * 4)
    pixels.fill(0)
    pixels[3] = 0
    const opaque = (1 * 3 + 1) * 4
    pixels[opaque] = 255; pixels[opaque + 1] = 255; pixels[opaque + 2] = 255; pixels[opaque + 3] = 255
    const strokes = extractImageStrokes(pixels, 3, 2, {})
    expect(strokes.length).toBeGreaterThan(0)
  })

  it('traces a filled rectangle as a closed ordered contour', () => {
    const width = 6, height = 5
    const pixels = new Uint8ClampedArray(width * height * 4)
    for (let y = 1; y <= 3; y++) for (let x = 2; x <= 4; x++) {
      const i = (y * width + x) * 4
      pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255
    }
    const contours = extractImageStrokes(pixels, width, height)
    expect(contours).toHaveLength(1)
    expect(contours[0].length).toBeGreaterThanOrEqual(4)
    expect(contours[0][0]).toEqual(contours[0][contours[0].length - 1])
  })

  it('keeps disconnected silhouettes as separate contours', () => {
    const width = 7, height = 3
    const pixels = new Uint8ClampedArray(width * height * 4)
    for (const x of [0, 1, 5, 6]) {
      const i = (1 * width + x) * 4
      pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255
    }
    expect(extractImageStrokes(pixels, width, height)).toHaveLength(2)
  })

  it('automatically traces light artwork on a dark opaque background', () => {
    const width = 8, height = 6
    const pixels = new Uint8ClampedArray(width * height * 4)
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255
    }
    for (let y = 2; y <= 3; y++) for (let x = 3; x <= 5; x++) {
      const i = (y * width + x) * 4
      pixels[i] = 255; pixels[i + 1] = 255; pixels[i + 2] = 255
    }
    const contours = extractImageStrokes(pixels, width, height)
    expect(contours).toHaveLength(1)
    expect(contours[0].length).toBeGreaterThanOrEqual(4)
    expect(contours[0][0]).toEqual(contours[0][contours[0].length - 1])
  })


  it('keeps diagonally touching pixels as two closed contours', () => {
    const width = 3, height = 3
    const pixels = new Uint8ClampedArray(width * height * 4).fill(255)
    for (const [x, y] of [[0, 0], [1, 1]]) {
      const i = (y * width + x) * 4
      pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255
    }
    const contours = extractImageStrokes(pixels, width, height, { maxPoints: 8 })
    expect(contours).toHaveLength(2)
    for (const contour of contours) {
      expect(contour.length).toBeGreaterThanOrEqual(4)
      expect(contour[0]).toEqual(contour[contour.length - 1])
    }
  })

  it('reserves a closed contour for each small separate subject within budget', () => {
    const width = 9, height = 3
    const pixels = new Uint8ClampedArray(width * height * 4).fill(255)
    for (const x of [0, 4, 8]) {
      const i = (1 * width + x) * 4
      pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255
    }
    const contours = extractImageStrokes(pixels, width, height, { maxPoints: 12 })
    expect(contours).toHaveLength(3)
    expect(contours.every(contour => contour.length === 4 && JSON.stringify(contour[0]) === JSON.stringify(contour[3]))).toBe(true)
  })

  it('prioritizes a substantial image contour over earlier isolated noise', () => {
    const width = 16, height = 12
    const pixels = new Uint8ClampedArray(width * height * 4).fill(255)
    const paint = (x: number, y: number) => {
      const i = (y * width + x) * 4
      pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255
    }
    paint(0, 0) // Isolated speck encountered first by the raster scan.
    for (let y = 3; y <= 9; y++) for (let x = 5; x <= 12; x++) paint(x, y)
    const strokes = extractImageStrokes(pixels, width, height, { maxStrokes: 1, maxPoints: 24 })
    expect(strokes).toHaveLength(1)
    const xs = strokes[0].map(([x]) => x)
    const ys = strokes[0].map(([, y]) => y)
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.5)
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.3)
  })

  it('ranks a compact filled subject above a longer one-pixel scratch', () => {
    const width = 32, height = 20
    const pixels = new Uint8ClampedArray(width * height * 4).fill(255)
    const paint = (x: number, y: number) => {
      const i = (y * width + x) * 4
      pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255
    }
    // The scratch has a longer perimeter, but encloses far less area.
    for (let x = 1; x <= 29; x++) paint(x, 2)
    for (let y = 8; y <= 14; y++) for (let x = 11; x <= 17; x++) paint(x, y)
    const strokes = extractImageStrokes(pixels, width, height, { maxStrokes: 1, maxPoints: 24 })
    expect(strokes).toHaveLength(1)
    const ys = strokes[0].map(([, y]) => y)
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.3)
  })

  it('ignores near-transparent antialias noise while retaining opaque artwork', () => {
    const width = 7, height = 7
    const pixels = new Uint8ClampedArray(width * height * 4)
    // A nearly invisible stray pixel should not become a launch contour.
    const noise = (0 * width + 0) * 4
    pixels[noise + 3] = 12
    // One fully opaque 3x3 mark is the actual transparent-PNG subject.
    for (let y = 2; y <= 4; y++) for (let x = 2; x <= 4; x++) {
      const i = (y * width + x) * 4
      pixels[i] = 255; pixels[i + 1] = 255; pixels[i + 2] = 255; pixels[i + 3] = 255
    }
    const strokes = extractImageStrokes(pixels, width, height)
    expect(strokes).toHaveLength(1)
    const xs = strokes[0].map(([x]) => x)
    const ys = strokes[0].map(([, y]) => y)
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.1)
    expect(Math.min(...xs)).toBeGreaterThan(-0.5)
    expect(Math.min(...ys)).toBeGreaterThan(-0.5)
  })

  it('uses safe defaults for non-finite tracing options', () => {
    const pixels = new Uint8ClampedArray(8 * 8 * 4)
    for (let i = 0; i < pixels.length; i += 4) pixels[i + 3] = 255
    const strokes = extractImageStrokes(pixels, 8, 8, {
      threshold: Number.NaN,
      maxStrokes: Number.NaN,
      maxPoints: Number.NaN,
    })
    expect(strokes).toHaveLength(1)
    expect(strokes[0].length).toBeLessThanOrEqual(2400)
  })

  it('rejects invalid rasters and respects output limits', () => {
    expect(extractImageStrokes(new Uint8ClampedArray(2), 4, 4)).toEqual([])
    const pixels = new Uint8ClampedArray(8 * 8 * 4)
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255
    }
    const limited = extractImageStrokes(pixels, 8, 8, { maxStrokes: 2, maxPoints: 4 })
    expect(limited).toHaveLength(1)
    expect(limited[0].length).toBeLessThanOrEqual(4)
    expect(limited[0][0]).toEqual(limited[0][limited[0].length - 1])
  })
  
  it('allows manually selecting light artwork on a dark background', () => {
    const width = 5, height = 5
    const pixels = new Uint8ClampedArray(width * height * 4)
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] = 0; pixels[i + 1] = 0; pixels[i + 2] = 0; pixels[i + 3] = 255
    }
    for (let y = 1; y <= 3; y++) for (let x = 1; x <= 3; x++) {
      const i = (y * width + x) * 4
      pixels[i] = 230; pixels[i + 1] = 230; pixels[i + 2] = 230
    }
    const light = extractImageStrokes(pixels, width, height, { threshold: 120, foreground: 'light' })
    const dark = extractImageStrokes(pixels, width, height, { threshold: 120, foreground: 'dark' })
    expect(light.length).toBeGreaterThan(0)
    expect(dark.length).toBeGreaterThan(0)
    const extent = (strokes: typeof light) => Math.max(...strokes.flat(2).map(Math.abs))
    expect(extent(light)).toBeLessThan(extent(dark))
  })

})


describe('手绘辅助工具', () => {
  it('按 4/6/8 向旋转复制笔画，并可叠加镜像', () => {
    const stroke: DrawingStroke = [[0.2, 0.1], [0.6, 0.4]]
    expect(createSymmetricStrokes(stroke, 4)).toHaveLength(4)
    expect(createSymmetricStrokes(stroke, 6)).toHaveLength(6)
    expect(createSymmetricStrokes(stroke, 8, true)).toHaveLength(16)
    expect(createSymmetricStrokes(stroke, 3)).toHaveLength(1)
  })

  it('对称变换不会输出非有限坐标或越界坐标', () => {
    const copies = createSymmetricStrokes([[0.8, 0.8], [1.2, -1.2]], 8, true)
    expect(copies.flat(2).every(value => Number.isFinite(value) && Math.abs(value) <= 1)).toBe(true)
  })

  it('平滑保留起点终点并减少中间点的尖锐抖动', () => {
    const stroke: DrawingStroke = [[0, 0], [0.5, 0.9], [1, 0]]
    const smooth = smoothDrawingStroke(stroke)
    expect(smooth[0]).toEqual(stroke[0])
    expect(smooth.at(-1)).toEqual(stroke.at(-1))
    expect(smooth[1][1]).toBeLessThan(0.9)
    expect(smoothDrawingStroke(stroke, 0)).toEqual(stroke)
  })
})


describe('绘画编辑工具', () => {
  it('橡皮擦擦除局部并保留同一笔画未触及的两端', () => {
    const source: DrawingStroke[] = [[[-0.8,0],[-0.6,0],[-0.4,0],[-0.2,0],[0,0],[0.2,0],[0.4,0],[0.6,0],[0.8,0]]]
    const result=eraseDrawingAtPoint(source,[0,0],0.12)
    expect(result).toHaveLength(2)
    expect(result[0][0]).toEqual([-0.8,0])
    expect(result[0].at(-1)).toEqual([-0.4,0])
    expect(result[1][0]).toEqual([0.4,0])
    expect(result[1].at(-1)).toEqual([0.8,0])
  })
  it('擦除笔刷经过的线段，即使没有采样点正好位于笔刷中心', () => {
    expect(eraseDrawingAtPoint([[[-1,0],[1,0]]],[0,0.02],0.05)).toEqual([])
  })
  it('无效擦除参数不会破坏图案', () => {
    const source: DrawingStroke[]=[[[0,0],[1,1]]]
    expect(eraseDrawingAtPoint(source,[Number.NaN,0])).toEqual(source)
    expect(eraseDrawingAtPoint(source,[0,0],-1)).toEqual(source)
  })
  it('变换保留笔画分离并支持旋转、镜像和缩放', () => {
    const source: DrawingStroke[]=[[[-0.5,0],[0.5,0]],[[0,-0.5],[0,0.5]]]
    expect(transformDrawing(source,{rotation:Math.PI/2})).toHaveLength(2)
    expect(transformDrawing(source,{mirrorX:true})[0][0][0]).toBeCloseTo(0.5)
    expect(transformDrawing(source,{scale:1.5})[0][0][0]).toBeCloseTo(-0.75)
  })
  it('变换后坐标有限且保持在画布范围', () => {
    const result=transformDrawing([[[0.9,0.9],[-0.9,-0.9]]],{rotation:1.2,scale:3})
    expect(result.flat(2).every(value=>Number.isFinite(value)&&Math.abs(value)<=1)).toBe(true)
  })
})


describe('图案印章', () => {
  it.each(['heart','star','circle','flower'] as const)('生成闭合的 %s 印章轮廓', type => {
    const result=createDrawingStamp(type,[0,0],0.2)
    expect(result).toHaveLength(1)
    expect(result[0].length).toBeGreaterThan(10)
    expect(result[0][0]).toEqual(result[0].at(-1))
    expect(result.flat(2).every(value=>Number.isFinite(value)&&Math.abs(value)<=1)).toBe(true)
  })
  it('限制印章尺寸和坐标，拒绝非法中心点', () => {
    expect(createDrawingStamp('star',[0.95,0.95],0.6).flat(2).every(v=>Math.abs(v)<=1)).toBe(true)
    expect(createDrawingStamp('heart',[Number.NaN,0])).toEqual([])
  })
})


describe('fillClosedDrawingAtPoint', () => {
  it('fills a closed contour with separate scanlines inside its boundary', async () => {
    const { fillClosedDrawingAtPoint } = await import('./drawing')
    const square: DrawingStroke = [[-0.5,-0.5],[0.5,-0.5],[0.5,0.5],[-0.5,0.5],[-0.5,-0.5]]
    const fill = fillClosedDrawingAtPoint([square], [0,0], 0.1)
    expect(fill.length).toBeGreaterThan(5)
    expect(fill.every(line => line.length === 2 && line[0][1] === line[1][1])).toBe(true)
    expect(fill.every(line => line[0][0] >= -0.5 && line[1][0] <= 0.5)).toBe(true)
  })

  it('rejects open contours and taps outside the shape', async () => {
    const { fillClosedDrawingAtPoint } = await import('./drawing')
    const open: DrawingStroke = [[-0.5,-0.5],[0.5,-0.5],[0.5,0.5],[-0.5,0.5]]
    expect(fillClosedDrawingAtPoint([open], [0,0])).toEqual([])
    const closed = [...open, [-0.5,-0.5] as [number,number]]
    expect(fillClosedDrawingAtPoint([closed], [0.8,0.8])).toEqual([])
  })

  it('chooses the smallest containing contour when shapes are nested', async () => {
    const { fillClosedDrawingAtPoint } = await import('./drawing')
    const outer: DrawingStroke = [[-0.8,-0.8],[0.8,-0.8],[0.8,0.8],[-0.8,0.8],[-0.8,-0.8]]
    const inner: DrawingStroke = [[-0.3,-0.3],[0.3,-0.3],[0.3,0.3],[-0.3,0.3],[-0.3,-0.3]]
    const fill = fillClosedDrawingAtPoint([outer, inner], [0,0], 0.05)
    expect(fill.length).toBeGreaterThan(0)
    expect(fill.every(line => line[0][0] >= -0.3 && line[1][0] <= 0.3)).toBe(true)
  })

  it('handles concave contours without drawing across empty regions', async () => {
    const { fillClosedDrawingAtPoint } = await import('./drawing')
    const concave: DrawingStroke = [[-0.6,-0.6],[0.6,-0.6],[0.6,-0.2],[-0.2,-0.2],[-0.2,0.6],[-0.6,0.6],[-0.6,-0.6]]
    const fill = fillClosedDrawingAtPoint([concave], [-0.4,0.3], 0.04)
    expect(fill.length).toBeGreaterThan(0)
    expect(fill.every(line => !(line[0][0] < -0.2 && line[1][0] > -0.2 && line[0][1] > -0.2))).toBe(true)
  })

  it('bounds spacing and output work for extreme input', async () => {
    const { fillClosedDrawingAtPoint } = await import('./drawing')
    const square: DrawingStroke = [[-0.5,-0.5],[0.5,-0.5],[0.5,0.5],[-0.5,0.5],[-0.5,-0.5]]
    expect(fillClosedDrawingAtPoint([square], [0,0], 0, 99999).length).toBeLessThanOrEqual(600)
    expect(fillClosedDrawingAtPoint([square], [Number.NaN,0])).toEqual([])
  })
})


describe('independent stroke selection and transforms', () => {
  it('selects the nearest stroke and rejects misses', async () => {
    const { findDrawingStrokeAtPoint } = await import('./drawing')
    const strokes: DrawingStroke[] = [[[-0.8,0],[ -0.4,0]], [[0.3,0.3],[0.8,0.3]]]
    expect(findDrawingStrokeAtPoint(strokes, [0.6,0.31])).toBe(1)
    expect(findDrawingStrokeAtPoint(strokes, [0,0.9])).toBe(-1)
    expect(findDrawingStrokeAtPoint(strokes, [Number.NaN,0])).toBe(-1)
  })

  it('moves only the selected stroke and clamps it within the canvas', async () => {
    const { moveDrawingStroke } = await import('./drawing')
    const original: DrawingStroke = [[0.7,0.2],[0.9,0.4]]
    const moved = moveDrawingStroke(original, [-0.2,0.1])
    expect(moved[0][0]).toBeCloseTo(0.5)
    expect(moved[0][1]).toBeCloseTo(0.3)
    expect(moved[1][0]).toBeCloseTo(0.7)
    expect(moved[1][1]).toBeCloseTo(0.5)
    const clamped = moveDrawingStroke(original, [0.8,0])
    expect(clamped[0][0]).toBeCloseTo(0.8)
    expect(clamped[1][0]).toBeCloseTo(1)
    expect(clamped[0][1]).toBeCloseTo(0.2)
    expect(clamped[1][1]).toBeCloseTo(0.4)
    expect(original).toEqual([[0.7,0.2],[0.9,0.4]])
  })

  it('scales around the stroke center, preserves aspect ratio, and stays in bounds', async () => {
    const { scaleDrawingStroke } = await import('./drawing')
    const original: DrawingStroke = [[-0.5,-0.25],[0.5,0.25]]
    const scaled = scaleDrawingStroke(original, 2)
    expect(scaled[0][0]).toBe(-1)
    expect(scaled[1][0]).toBe(1)
    expect(scaled[0][1]).toBe(-0.5)
    expect(scaled[1][1]).toBe(0.5)
    const reduced = scaleDrawingStroke(original, 0.5)
    expect(reduced).toEqual([[-0.25,-0.125],[0.25,0.125]])
  })

  it('handles invalid transforms without mutating source data', async () => {
    const { moveDrawingStroke, scaleDrawingStroke } = await import('./drawing')
    const stroke: DrawingStroke = [[-0.2,0.1],[0.4,0.6]]
    expect(moveDrawingStroke(stroke, [Number.NaN,0])).toEqual(stroke)
    expect(scaleDrawingStroke(stroke, Number.POSITIVE_INFINITY)).toEqual(stroke)
    expect(stroke).toEqual([[-0.2,0.1],[0.4,0.6]])
  })
})


describe('custom firework point preparation', () => {
  it('centers the drawing and preserves its outline proportions', async () => {
    const { createCustomFireworkPoints } = await import('./drawing')
    const shape: DrawingStroke[] = [[[-0.8,-0.2],[0.2,-0.2],[0.2,0.4],[-0.8,0.4]]]
    const points = createCustomFireworkPoints(shape, 32, 1)
    expect(points).toHaveLength(32)
    const minX = Math.min(...points.map(point => point[0]))
    const maxX = Math.max(...points.map(point => point[0]))
    const minY = Math.min(...points.map(point => point[1]))
    const maxY = Math.max(...points.map(point => point[1]))
    expect((minX + maxX) * 0.5).toBeCloseTo(0, 5)
    expect((minY + maxY) * 0.5).toBeCloseTo(0, 5)
    expect(Math.max(...points.map(point => Math.hypot(...point)))).toBeCloseTo(1, 8)
  })

  it('accounts for the stage aspect ratio and rejects invalid input', async () => {
    const { createCustomFireworkPoints } = await import('./drawing')
    const shape: DrawingStroke[] = [[[-0.5,0],[0.5,0]]]
    const square = createCustomFireworkPoints(shape, 8, 1)
    const wide = createCustomFireworkPoints(shape, 8, 2)
    expect(wide[0][0]).toBeCloseTo(square[0][0], 8)
    expect(createCustomFireworkPoints(shape, 8, Number.NaN)).toEqual([])
    expect(createCustomFireworkPoints([], 8)).toEqual([])
  })
})
