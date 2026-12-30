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

export async function loadUserBackground(): Promise<UserBackground | null> {
  const value = await withStore<UserBackground | undefined>('readonly', store => store.get(KEY))
  return value?.blob instanceof Blob ? value : null
}
