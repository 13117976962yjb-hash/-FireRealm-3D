import { describe, expect, it } from 'vitest'
import { REAL_SCENE_BACKGROUNDS, getRealSceneBackground } from './backgrounds'

describe('真实实景背景目录', () => {
  it('只收录有来源、摄影师和许可标记的真实摄影', () => {
    expect(REAL_SCENE_BACKGROUNDS.length).toBeGreaterThanOrEqual(4)
    expect(new Set(REAL_SCENE_BACKGROUNDS.map(item => item.id)).size).toBe(REAL_SCENE_BACKGROUNDS.length)
    for (const item of REAL_SCENE_BACKGROUNDS) {
      expect(item.kind).toBe('real-photo')
      expect(item.license).toBe('Unsplash License')
      expect(item.photoUrl.startsWith('https://images.unsplash.com/')).toBe(true)
      expect(item.sourceUrl.startsWith('https://unsplash.com/photos/')).toBe(true)
      expect(item.photographer.trim().length).toBeGreaterThan(0)
      expect(item.profileUrl.startsWith('https://unsplash.com/@')).toBe(true)
    }
  })

  it('按稳定 ID 返回背景，不存在的 ID 不得静默回退', () => {
    expect(getRealSceneBackground(REAL_SCENE_BACKGROUNDS[0].id)).toEqual(REAL_SCENE_BACKGROUNDS[0])
    expect(getRealSceneBackground('missing')).toBeUndefined()
  })
})
