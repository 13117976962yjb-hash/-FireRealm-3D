import { describe, expect, it } from 'vitest'
import { cloneGalleryStrokes, validateGalleryWork, type GalleryWork } from './gallery'

const validWork: GalleryWork = {
  schemaVersion: 1,
  kind: 'custom',
  id: 'work-1',
  title: '测试烟花',
  createdAt: 1,
  thumbnail: 'data:image/jpeg;base64,AA==',
  strokes: [[[0, 0], [1, 1]]],
  presetId: 'peony',
  color: '#ffbd65',
  power: 1,
  quality: '均衡',
}

describe('gallery work validation', () => {
  it('accepts a complete replayable work record', () => {
    expect(validateGalleryWork(validWork)).toBe(true)
  })

  it('rejects invalid thumbnail and non-finite drawing points', () => {
    expect(validateGalleryWork({ ...validWork, thumbnail: 'https://example.com/image.jpg' })).toBe(false)
    expect(validateGalleryWork({ ...validWork, strokes: [[[0, Number.NaN]]] })).toBe(false)
  })

  it('requires a plan identifier for show replays', () => {
    expect(validateGalleryWork({ ...validWork, kind: 'show' })).toBe(false)
    expect(validateGalleryWork({ ...validWork, kind: 'show', showPlanId: 'fan' })).toBe(true)
  })

  it('rejects unsupported schema versions and invalid settings', () => {
    expect(validateGalleryWork({ ...validWork, schemaVersion: 2 })).toBe(false)
    expect(validateGalleryWork({ ...validWork, power: 9 })).toBe(false)
  })

  it('rejects oversized or out-of-bounds drawing data', () => {
    expect(validateGalleryWork({ ...validWork, title: 'x'.repeat(41) })).toBe(false)
    expect(validateGalleryWork({ ...validWork, strokes: [[[1.2, 0], [0, 1]]] })).toBe(false)
    expect(validateGalleryWork({ ...validWork, strokes: Array.from({ length: 501 }, () => [[0, 0], [1, 1]]) })).toBe(false)
  })

  it('accepts supported image data URLs and rejects non-image or malformed data', () => {
    expect(validateGalleryWork({ ...validWork, thumbnail: 'data:image/webp;base64,AA==' })).toBe(true)
    expect(validateGalleryWork({ ...validWork, thumbnail: 'data:text/html;base64,AA==' })).toBe(false)
    expect(validateGalleryWork({ ...validWork, thumbnail: 'data:image/jpeg;base64,***' })).toBe(false)
  })

  it('deep-clones strokes so later edits cannot mutate a saved snapshot', () => {
    const copy = cloneGalleryStrokes(validWork.strokes)
    copy[0][0][0] = 0.5
    expect(validWork.strokes[0][0][0]).toBe(0)
  })
})
