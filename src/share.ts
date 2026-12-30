/** 分享链接：把作品参数压缩后放进网址的 # 部分，不经过任何服务器。 */
import { validateGalleryWork, type GalleryWork } from './gallery'
import type { DrawingStroke } from './drawing'

export const SHARE_PREFIX = '#w='
export const MAX_SHARE_CODE_CHARS = 32_000
const MAX_DECODED_BYTES = 1_000_000
const MAX_SHARED_POINTS = 6_000
const MAX_SHARED_STROKES = 500
const MAX_DECODED_POINTS = 40_000
const PLACEHOLDER_THUMBNAIL = 'data:image/jpeg;base64,AA=='

const toBase64Url = (bytes: Uint8Array) => {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/, '')
}
const fromBase64Url = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0))

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit: number) {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream).getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > limit) {
      await reader.cancel()
      throw new Error('分享内容过大。')
    }
    chunks.push(value)
  }
  return new Uint8Array(await new Blob(chunks as BlobPart[]).arrayBuffer())
}

/** 点太多时每笔均匀抽稀（保留首尾点），让链接不会过长。 */
export function thinStrokes(strokes: DrawingStroke[], maxPoints = MAX_SHARED_POINTS): DrawingStroke[] {
  const total = strokes.reduce((sum, stroke) => sum + stroke.length, 0)
  if (total <= maxPoints) return strokes
  const step = Math.ceil(total / maxPoints)
  return strokes.map(stroke => stroke.filter((_, i) => i % step === 0 || i === stroke.length - 1))
}

export async function encodeShareCode(work: GalleryWork): Promise<string> {
  const payload = {
    v: 1, k: work.kind, t: work.title, p: work.presetId, c: work.color, w: work.power, q: work.quality,
    ...(work.showPlanId ? { n: work.showPlanId } : {}),
    s: thinStrokes(work.strokes).map(stroke => stroke.flatMap(([x, y]) => [Math.round(x * 1000), Math.round(y * 1000)])),
  }
  const bytes = new TextEncoder().encode(JSON.stringify(payload))
  const code = typeof CompressionStream === 'undefined'
    ? 'j' + toBase64Url(bytes)
    : 'z' + toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw'), MAX_DECODED_BYTES))
  if (code.length > MAX_SHARE_CODE_CHARS) throw new Error('图案太复杂，无法生成分享链接。请减少笔画。')
  return code
}

/** 链接来自别人，先限制结构和数值规模，再分配坐标对象。 */
export async function decodeShareCode(code: string): Promise<GalleryWork | null> {
  try {
    if (!code || code.length > MAX_SHARE_CODE_CHARS) return null
    let bytes = fromBase64Url(code.slice(1))
    if (code[0] === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'), MAX_DECODED_BYTES)
    else if (code[0] !== 'j') return null
    const data = JSON.parse(new TextDecoder().decode(bytes))
    if (data?.v !== 1 || !Array.isArray(data.s) || data.s.length > MAX_SHARED_STROKES) return null

    // Validate untrusted flat arrays before map()/Array.from() can amplify their
    // memory footprint. Gallery validation below remains the final schema check.
    let pointCount = 0
    for (const flat of data.s) {
      if (!Array.isArray(flat) || flat.length % 2 !== 0) return null
      pointCount += flat.length / 2
      if (pointCount > MAX_DECODED_POINTS) return null
      for (const value of flat) {
        if (!Number.isSafeInteger(value) || Math.abs(value) > 1050) return null
      }
    }

    const strokes = data.s.map((flat: number[]) =>
      Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2] / 1000, flat[i * 2 + 1] / 1000]),
    )
    const work: unknown = {
      schemaVersion: 1, id: 'shared-work', createdAt: Date.now(), thumbnail: PLACEHOLDER_THUMBNAIL,
      kind: data.k, title: data.t, presetId: data.p, color: data.c, power: data.w, quality: data.q,
      ...(data.n === undefined ? {} : { showPlanId: data.n }),
      strokes,
    }
    return validateGalleryWork(work) && [0, 1, 2].includes(work.power) ? work : null
  } catch {
    return null
  }
}
