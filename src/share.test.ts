import { describe, expect, it } from 'vitest'
import type { GalleryWork } from './gallery'
import { decodeShare, encodeShare, MAX_SHARE_POINTS, thinStrokes } from './share'

const work: GalleryWork = {
  schemaVersion: 1, id: 'a', kind: 'custom', title: '送给你的心', createdAt: 1, thumbnail: 'data:image/jpeg;base64,AA==',
  strokes: [[[0, 0.5], [-0.5, 0], [0, -0.8]]], presetId: 'peony', color: '#ff6699', power: 1, quality: '均衡',
}

describe('作品分享链接', () => {
  it('图案、参数和中文名称都能还原', () => {
    const decoded = decodeShare(encodeShare(work))
    expect(decoded?.title).toBe('送给你的心')
    expect(decoded?.strokes).toEqual(work.strokes)
    expect(decoded?.color).toBe('#ff6699')
  })

  it('乱改过的链接会被拒绝', () => {
    expect(decodeShare('#w=abc')).toBeNull()
    expect(decodeShare('#other')).toBeNull()
    expect(decodeShare(encodeShare({ ...work, presetId: 'nope' }))).toBeNull()
    expect(decodeShare(encodeShare({ ...work, color: 'red' }))).toBeNull()
  })

  it('复杂图案抽稀后仍保留每笔首尾', () => {
    const long = Array.from({ length: 5000 }, (_, i) => [i / 5000, 0] as [number, number])
    const thinned = thinStrokes([long, long])
    expect(thinned.reduce((sum, stroke) => sum + stroke.length, 0)).toBeLessThanOrEqual(MAX_SHARE_POINTS)
    expect(thinned[1][0]).toEqual(long[0])
    expect(thinned[1].at(-1)).toEqual(long.at(-1))
  })
})
