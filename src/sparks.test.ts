import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { createSparkSystem, stepSpark, type Spark } from './sparks'

const spark = (): Spark => ({ x: 0, y: 0, z: 0, vx: 4, vy: 0, vz: 0, age: 0, life: 0.5, r: 1, g: 1, b: 1, gravity: 6, drag: 1, streak: 0.05, seed: 0.3 })

describe('细碎火花', () => {
  it('受阻力减速、受重力下坠，到寿命后熄灭', () => {
    const s = spark()
    expect(stepSpark(s, 0.2)).toBe(true)
    expect(s.vx).toBeLessThan(4)
    expect(s.y).toBeLessThan(0)
    expect(stepSpark(s, 0.4)).toBe(false)
  })

  it('数量不超过容量，清空后归零', () => {
    const system = createSparkSystem(new THREE.Scene(), 3, new THREE.Texture())
    for (let i = 0; i < 10; i++) system.emit(spark())
    expect(system.count).toBe(3)
    system.step(1)
    expect(system.count).toBe(0)
    system.emit(spark())
    system.clear()
    expect(system.count).toBe(0)
  })
})
