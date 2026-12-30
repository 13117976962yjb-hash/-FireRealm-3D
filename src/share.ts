/** 把一件作品编进链接里分享：不需要服务器，图案和参数都在网址的 # 后面。 */
import type { DrawingStroke } from './drawing'
import { FIREWORK_PRESETS } from './fireworks'
import { validateGalleryWork, type GalleryWork } from './gallery'

export const SHARE_PREFIX = '#w='
/** 链接不能太长，否则聊天软件会截断。 */
export const MAX_SHARE_POINTS = 600
const MAX_SHARE_CHARS = 20_000
const PLACEHOLDER = 'data:image/jpeg;base64,AA=='

/** 点数过多时等距抽稀，每一笔保留首尾。 */
export function thinStrokes(strokes: DrawingStroke[], limit = MAX_SHARE_POINTS): DrawingStroke[] {
  const total = strokes.reduce((sum, stroke) => sum + stroke.length, 0)
  if (total <= limit) return strokes
  const keep = strokes.slice(0, Math.floor(limit / 2))
  const spare = limit - keep.length * 2
  const points = keep.reduce((sum, stroke) => sum + stroke.length, 0)
  return keep.map(stroke => {
    const count = Math.min(stroke.length, 2 + Math.floor(spare * stroke.length / points))
    if (count >= stroke.length) return stroke
    return Array.from({ length: count }, (_, i) => stroke[Math.round(i * (stroke.length - 1) / (count - 1))])
  })
}

export function encodeShare(work: GalleryWork): string {
  const data = {
    v: 1, k: work.kind, s: work.showPlanId, p: work.presetId, c: work.color, w: work.power, q: work.quality, t: work.title,
    d: thinStrokes(work.strokes).map(stroke => stroke.flatMap(([x, y]) => [Math.round(x * 1000), Math.round(y * 1000)])),
  }
  const bytes = new TextEncoder().encode(JSON.stringify(data))
  return SHARE_PREFIX + btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** 链接来自外部，任何不合规的内容一律返回 null。 */
export function decodeShare(hash: string): GalleryWork | null {
  if (!hash.startsWith(SHARE_PREFIX) || hash.length > MAX_SHARE_CHARS) return null
  try {
    const binary = atob(hash.slice(SHARE_PREFIX.length).replace(/-/g, '+').replace(/_/g, '/'))
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, char => char.charCodeAt(0))))
    if (data?.v !== 1 || !Array.isArray(data.d) || !FIREWORK_PRESETS.some(preset => preset.id === data.p)) return null
    const strokes = data.d.map((flat: unknown) => {
      if (!Array.isArray(flat) || flat.length % 2 || flat.some(n => typeof n !== 'number')) throw new Error('bad stroke')
      return Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2] / 1000, flat[i * 2 + 1] / 1000] as [number, number])
    })
    const work = {
      schemaVersion: 1, id: 'shared', createdAt: 0, thumbnail: PLACEHOLDER,
      kind: data.k, ...(data.s === undefined ? {} : { showPlanId: data.s }),
      title: data.t, presetId: data.p, color: data.c, power: data.w, quality: data.q, strokes,
    }
    return validateGalleryWork(work) && (work.kind !== 'custom' || strokes.length > 0) ? work : null
  } catch {
    return null
  }
}
