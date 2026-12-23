import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { getAllowedParticleCount, getRocketLaunchSpeed, stepParticle, stepRocket } from './physics'

describe('三维粒子物理', () => {
  it('重力会使粒子产生向下加速度', () => {
    const position = new Vector3(0, 10, 0)
    const velocity = new Vector3(0, 0, 0)

    stepParticle(position, velocity, 1 / 60)

    expect(velocity.y).toBeLessThan(0)
    expect(position.y).toBeLessThan(10)
  })

  it('阻力会逐步降低粒子速度', () => {
    const position = new Vector3()
    const velocity = new Vector3(10, 0, 0)

    stepParticle(position, velocity, 1 / 60)

    expect(velocity.x).toBeGreaterThan(0)
    expect(velocity.x).toBeLessThan(10)
    expect(position.x).toBeGreaterThan(0)
  })

  it('零时间或负时间不会改变粒子状态', () => {
    const position = new Vector3(1, 2, 3)
    const velocity = new Vector3(4, 5, 6)
    const originalPosition = position.clone()
    const originalVelocity = velocity.clone()

    stepParticle(position, velocity, 0)
    stepParticle(position, velocity, -1)

    expect(position.equals(originalPosition)).toBe(true)
    expect(velocity.equals(originalVelocity)).toBe(true)
  })

  it('单步积分时间不会超过安全上限', () => {
    const positionA = new Vector3()
    const velocityA = new Vector3(1, 2, 3)
    const positionB = new Vector3()
    const velocityB = new Vector3(1, 2, 3)

    stepParticle(positionA, velocityA, 1)
    stepParticle(positionB, velocityB, 0.04)

    expect(positionA.distanceTo(positionB)).toBeLessThan(1e-10)
    expect(velocityA.distanceTo(velocityB)).toBeLessThan(1e-10)
  })
})


describe('粒子预算保护', () => {
  it('正常情况下允许请求的粒子数', () => {
    expect(getAllowedParticleCount(200, 300, 1000)).toBe(200)
  })

  it('接近上限时只允许剩余容量', () => {
    expect(getAllowedParticleCount(300, 900, 1000)).toBe(100)
  })

  it('达到上限后阻止继续生成', () => {
    expect(getAllowedParticleCount(100, 1000, 1000)).toBe(0)
  })

  it('无效参数不会产生粒子', () => {
    expect(getAllowedParticleCount(Number.NaN, 0, 100)).toBe(0)
    expect(getAllowedParticleCount(100, 0, Number.POSITIVE_INFINITY)).toBe(0)
  })
})


describe('火箭弹道高度计算', () => {
  it('按目标高度计算到达顶点所需的初速度', () => {
    const speed = getRocketLaunchSpeed(-14, 8)
    expect((speed * speed) / (2 * 5.2)).toBeCloseTo(22, 8)
  })

  it('目标高度提高时，所需初速度同步提高', () => {
    expect(getRocketLaunchSpeed(-14, 20)).toBeGreaterThan(getRocketLaunchSpeed(-14, 8))
  })

  it('异常参数安全返回零，极端高度受到限制', () => {
    expect(getRocketLaunchSpeed(Number.NaN, 8)).toBe(0)
    expect(getRocketLaunchSpeed(-14, 1000)).toBeCloseTo(Math.sqrt(2 * 5.2 * 42))
  })
})


describe('火箭升空与顶点判定', () => {
  it('火箭在到达顶点前持续上升，顶点后才触发绽放', async () => {
    const { stepRocket } = await import('./physics')
    const position = new Vector3(0, -14, 0)
    const velocity = new Vector3(0, getRocketLaunchSpeed(-14, 8), 0)
    let reachedApex = false
    let steps = 0
    while (!reachedApex && steps < 1000) {
      reachedApex = stepRocket(position, velocity, 1 / 120)
      steps++
      if (!reachedApex) expect(velocity.y).toBeGreaterThan(0)
    }
    expect(reachedApex).toBe(true)
    expect(position.y).toBeGreaterThan(7.9)
    expect(position.y).toBeLessThan(8.1)
    expect(velocity.y).toBeLessThanOrEqual(0)
  })

  it('无效或零时间不会提前触发火箭绽放', async () => {
    const { stepRocket } = await import('./physics')
    const position = new Vector3(0, -14, 0)
    const velocity = new Vector3(0, 20, 0)
    expect(stepRocket(position, velocity, 0)).toBe(false)
    expect(stepRocket(position, velocity, Number.NaN)).toBe(false)
    expect(position.y).toBe(-14)
    expect(velocity.y).toBe(20)
  })
})


describe('品种空气阻力参数', () => {
  it('较高阻力会比基准阻力更快降低水平速度', () => {
    const baselinePosition = new Vector3()
    const baselineVelocity = new Vector3(10, 0, 0)
    const highDragPosition = new Vector3()
    const highDragVelocity = new Vector3(10, 0, 0)
    for (let i = 0; i < 120; i++) {
      stepParticle(baselinePosition, baselineVelocity, 1 / 120, 0, 1)
      stepParticle(highDragPosition, highDragVelocity, 1 / 120, 0, 1.4)
    }
    expect(highDragVelocity.x).toBeLessThan(baselineVelocity.x)
    expect(highDragPosition.x).toBeLessThan(baselinePosition.x)
  })

  it('异常阻力系数回退到安全默认值', () => {
    const a = new Vector3()
    const va = new Vector3(10, 0, 0)
    const b = new Vector3()
    const vb = new Vector3(10, 0, 0)
    stepParticle(a, va, 1 / 60, 0, Number.NaN)
    stepParticle(b, vb, 1 / 60, 0, 1)
    expect(va.distanceTo(vb)).toBeLessThan(1e-10)
  })
})


describe('速度相关空气阻力与下垂', () => {
  it('高速星体比低速星体受到更强的空气减速', () => {
    const fastPosition = new Vector3()
    const fastVelocity = new Vector3(24, 0, 0)
    const slowPosition = new Vector3()
    const slowVelocity = new Vector3(4, 0, 0)
    for (let i = 0; i < 60; i++) {
      stepParticle(fastPosition, fastVelocity, 1 / 120, 0, 1)
      stepParticle(slowPosition, slowVelocity, 1 / 120, 0, 1)
    }
    expect(fastVelocity.x / 24).toBeLessThan(slowVelocity.x / 4)
  })
  it('持续受重力与阻力作用时形成平滑下垂且不产生非有限值', () => {
    const position = new Vector3()
    const velocity = new Vector3(8, 4, 0)
    for (let i = 0; i < 240; i++) stepParticle(position, velocity, 1 / 120, 1.15, 1.2)
    expect(position.y).toBeLessThan(0)
    expect([position.x, position.y, velocity.x, velocity.y].every(Number.isFinite)).toBe(true)
    expect(velocity.length()).toBeLessThan(8)
  })
})


describe('物理输入有限值防护', () => {
  it('将异常粒子位置与速度隔离在 GPU 场景之外', () => {
    const position = new Vector3(Number.NaN, 2, 0)
    const velocity = new Vector3(3, Number.POSITIVE_INFINITY, 0)
    stepParticle(position, velocity, 1 / 60)
    expect(position.toArray().every(Number.isFinite)).toBe(true)
    expect(velocity.toArray().every(Number.isFinite)).toBe(true)
    expect(position.y).toBe(-10000)
    expect(velocity.length()).toBe(0)
  })
  it('火箭异常向量会被安全终止', () => {
    const position = new Vector3(0, 1, 0)
    const velocity = new Vector3(0, Number.NaN, 0)
    expect(stepRocket(position, velocity, 1 / 60)).toBe(true)
    expect(position.toArray().every(Number.isFinite)).toBe(true)
    expect(velocity.toArray().every(Number.isFinite)).toBe(true)
  })
})
