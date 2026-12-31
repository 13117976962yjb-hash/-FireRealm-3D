import { describe, expect, it } from 'vitest'
import type { GalleryWork } from './gallery'
import { decodeShareCode, encodeShareCode, thinStrokes } from './share'

const work: GalleryWork = {
  schemaVersion: 1, kind: 'custom', id: 'w', title: '新年快乐', createdAt: 1,
  thumbnail: 'data:image/jpeg;base64,AA==', strokes: [[[-0.5, 0.25], [1, -1]]],
  presetId: 'peony', color: '#ffbd65', power: 2, quality: '均衡',
}

function rawShareCode(strokes: unknown): string {
  const payload = {
    v: 1, k: 'custom', t: '边界测试', p: 'peony', c: '#ffbd65', w: 1, q: '均衡', s: strokes,
  }
  // btoa 只接受单字节字符，中文标题要先转成 UTF-8。
  return 'j' + btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(payload))))
}

describe('share links', () => {
  it('round-trips a drawing with a Chinese title', async () => {
    const decoded = await decodeShareCode(await encodeShareCode(work))
    expect(decoded).toMatchObject({ kind: 'custom', title: '新年快乐', strokes: work.strokes, power: 2, color: '#ffbd65' })
  })

  it('rejects damaged or hostile input', async () => {
    for (const code of ['', 'zzzz', 'x123', 'j' + btoa('{"v":1}'), 'j'.repeat(40_000)]) {
      expect(await decodeShareCode(code)).toBeNull()
    }
    expect(await decodeShareCode(await encodeShareCode({ ...work, color: 'red' }))).toBeNull()
    expect(await decodeShareCode(await encodeShareCode({ ...work, power: 1.5 }))).toBeNull()
  })

  it('rejects excessive stroke counts before constructing point objects', async () => {
    const strokes = Array.from({ length: 501 }, () => [0, 0])
    expect(await decodeShareCode(rawShareCode(strokes))).toBeNull()
  })

  it('rejects non-integer and out-of-range encoded coordinates', async () => {
    expect(await decodeShareCode(rawShareCode([[0, 1.25]]))).toBeNull()
    expect(await decodeShareCode(rawShareCode([[0, 1051]]))).toBeNull()
    expect(await decodeShareCode(rawShareCode([[0, Number.MAX_SAFE_INTEGER + 1]]))).toBeNull()
  })

  it('thins very large drawings but keeps stroke ends', () => {
    const long = Array.from({ length: 1000 }, (_, i) => [i / 1000, 0] as [number, number])
    const [thinned] = thinStrokes([long], 100)
    expect(thinned.length).toBeLessThanOrEqual(101)
    expect(thinned.at(-1)).toEqual(long.at(-1))
  })
})
