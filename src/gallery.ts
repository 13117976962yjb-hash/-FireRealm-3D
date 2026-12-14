import type { DrawingStroke } from './drawing'

export type GalleryWork = {
  schemaVersion: 1
  kind: 'single' | 'custom' | 'show'
  showPlanId?: string
  id: string
  title: string
  createdAt: number
  thumbnail: string
  strokes: DrawingStroke[]
  presetId: string
  color: string
  power: number
  quality: '省电' | '均衡' | '极致'
}

const DATABASE_NAME = 'fire-realm-gallery'
const STORE_NAME = 'works'
const DATABASE_VERSION = 1
const MAX_GALLERY_WORKS = 50
const MAX_THUMBNAIL_CHARS = 3_000_000
const MAX_STROKES = 500
const MAX_DRAWING_POINTS = 40_000

export function cloneGalleryStrokes(strokes: DrawingStroke[]): DrawingStroke[] {
  return strokes.map(stroke => stroke.map(([x, y]) => [x, y] as [number, number]))
}

export function validateGalleryWork(value: unknown): value is GalleryWork {
  if (!value || typeof value !== 'object') return false
  const work = value as Partial<GalleryWork>
  if (work.schemaVersion !== 1 || typeof work.id !== 'string' || !work.id) return false
  if (!['single', 'custom', 'show'].includes(work.kind ?? '')) return false
  if (work.kind === 'show' && typeof work.showPlanId !== 'string') return false
  if (typeof work.title !== 'string' || !work.title.trim() || work.title.length > 40) return false
  if (typeof work.createdAt !== 'number' || !Number.isFinite(work.createdAt) || work.createdAt < 0) return false
  if (typeof work.thumbnail !== 'string' || work.thumbnail.length > MAX_THUMBNAIL_CHARS ||
      !/^data:image\\/(jpeg|png|webp);base64,[a-z0-9+/]+=*$/i.test(work.thumbnail)) return false
  if (!Array.isArray(work.strokes) || work.strokes.length > MAX_STROKES || typeof work.presetId !== 'string' || !work.presetId.trim() || work.presetId.length > 80) return false
  const pointCount = work.strokes.reduce((total, stroke) => total + (Array.isArray(stroke) ? stroke.length : 0), 0)
  if (pointCount > MAX_DRAWING_POINTS) return false
  if (typeof work.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(work.color)) return false
  if (typeof work.power !== 'number' || !Number.isFinite(work.power) || work.power < 0 || work.power > 2) return false
  if (!['省电', '均衡', '极致'].includes(work.quality ?? '')) return false
  return work.strokes.every(stroke => Array.isArray(stroke) && stroke.every(point =>
    Array.isArray(point) && point.length === 2 && point.every(number => typeof number === 'number' && Number.isFinite(number) && Math.abs(number) <= 1.05),
  ))
}

function openGalleryDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前浏览器不支持本地作品库（IndexedDB）。'))
      return
    }
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        const store = database.createObjectStore(STORE_NAME, { keyPath: 'id' })
        store.createIndex('createdAt', 'createdAt', { unique: false })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('无法打开作品库。'))
    request.onblocked = () => reject(new Error('作品库正在被其他页面占用，请关闭其他焰界页面后重试。'))
  })
}

export async function saveGalleryWork(work: GalleryWork): Promise<void> {
  if (!validateGalleryWork(work)) throw new Error('作品数据不完整或格式不正确，未保存。')
  const database = await openGalleryDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    const request = store.getAll()
    request.onsuccess = () => {
      const existing = (request.result as unknown[]).filter(validateGalleryWork)
      const withoutCurrent = existing.filter(item => item.id !== work.id)
      withoutCurrent.sort((a, b) => a.createdAt - b.createdAt)
      const overflow = Math.max(0, withoutCurrent.length + 1 - MAX_GALLERY_WORKS)
      for (const expired of withoutCurrent.slice(0, overflow)) store.delete(expired.id)
      store.put(work)
    }
    request.onerror = () => transaction.abort()
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('保存作品失败。'))
    transaction.onabort = () => reject(transaction.error ?? new Error('保存已取消。'))
  }).finally(() => database.close())
}

export async function listGalleryWorks(): Promise<GalleryWork[]> {
  const database = await openGalleryDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readonly')
    const request = transaction.objectStore(STORE_NAME).getAll()
    request.onsuccess = () => {
      const works = (request.result as unknown[]).filter(validateGalleryWork)
      works.sort((a, b) => b.createdAt - a.createdAt)
      resolve(works)
    }
    request.onerror = () => reject(request.error ?? new Error('读取作品库失败。'))
    transaction.oncomplete = () => database.close()
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error('读取作品库失败。')) }
  })
}

export async function deleteGalleryWork(id: string): Promise<void> {
  const database = await openGalleryDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, 'readwrite')
    transaction.objectStore(STORE_NAME).delete(id)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('删除作品失败。'))
    transaction.onabort = () => reject(transaction.error ?? new Error('删除已取消。'))
  }).finally(() => database.close())
}
