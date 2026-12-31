/** 用户自己上传的背景照片：缩小后存在本机浏览器里，下次打开还在，不会上传到任何服务器。 */
export type UserBackground = { blob: Blob; name: string }

const DATABASE = 'fire-realm-background'
const STORE = 'photo'
const KEY = 'current'
export const MAX_PHOTO_EDGE = 2048

/** 等比缩小到最长边不超过上限，小图保持原样。 */
export function fitWithin(width: number, height: number, max = MAX_PHOTO_EDGE): [number, number] {
  const scale = Math.min(1, max / Math.max(1, width, height))
  return [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))]
}

/** 手机原图动辄几千万像素，先缩小再用，省内存也省电。 */
export async function preparePhoto(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const [width, height] = fitWithin(image.naturalWidth, image.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas unavailable')
    context.drawImage(image, 0, 0, width, height)
    return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('encode failed')), 'image/jpeg', 0.9))
  } finally {
    URL.revokeObjectURL(url)
  }
}

function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DATABASE, 1)
    open.onupgradeneeded = () => { open.result.createObjectStore(STORE) }
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const database = open.result
      const transaction = database.transaction(STORE, mode)
      const request = run(transaction.objectStore(STORE))
      transaction.oncomplete = () => { database.close(); resolve(request.result) }
      transaction.onabort = transaction.onerror = () => { database.close(); reject(transaction.error) }
    }
  })
}

export async function saveUserBackground(photo: UserBackground): Promise<void> {
  await withStore('readwrite', store => store.put(photo, KEY))
}

export async function deleteUserBackground(): Promise<void> {
  await withStore('readwrite', store => store.delete(KEY))
}

export async function loadUserBackground(): Promise<UserBackground | null> {
  const value = await withStore<UserBackground | undefined>('readonly', store => store.get(KEY))
  return value?.blob instanceof Blob ? value : null
}

/** 照片越亮，默认压暗得越多，烟花才不会糊成一片白。返回暗度百分比。 */
export function suggestDimming(brightness: number): number {
  if (!Number.isFinite(brightness)) return 45
  return Math.round(Math.min(75, Math.max(35, 25 + brightness * 130)))
}

/** 取照片上半部分（天空所在处）的平均亮度，0 到 1。读不出来时返回 NaN。 */
export function measureSkyBrightness(image: CanvasImageSource): number {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 24
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return NaN
  try {
    context.drawImage(image, 0, 0, 24, 24)
    const { data } = context.getImageData(0, 0, 24, 14)
    let total = 0
    for (let i = 0; i < data.length; i += 4) total += data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722
    return total / (data.length / 4) / 255
  } catch {
    return NaN
  }
}
