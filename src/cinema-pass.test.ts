import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { createNoiseTexture } from './cinema-pass'

describe('cinematic noise texture', () => {
  it('uses a single red channel because the shader reads only .r', () => {
    const texture = createNoiseTexture()
    try {
      expect(texture.format).toBe(THREE.RedFormat)
      expect(texture.type).toBe(THREE.UnsignedByteType)
      expect(texture.image.width).toBe(256)
      expect(texture.image.height).toBe(256)
      expect(texture.image.data).toBeInstanceOf(Uint8Array)
      expect(texture.image.data).toHaveLength(256 * 256)
      expect(texture.wrapS).toBe(THREE.RepeatWrapping)
      expect(texture.wrapT).toBe(THREE.RepeatWrapping)
      expect(texture.minFilter).toBe(THREE.LinearFilter)
      expect(texture.magFilter).toBe(THREE.LinearFilter)
    } finally {
      texture.dispose()
    }
  })

  it('produces repeatable noise data for stable backgrounds', () => {
    const first = createNoiseTexture()
    const second = createNoiseTexture()
    try {
      expect(first.image.data).toEqual(second.image.data)
    } finally {
      first.dispose()
      second.dispose()
    }
  })
})
