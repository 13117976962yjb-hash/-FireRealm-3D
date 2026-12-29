import * as THREE from 'three'

/** 细碎火花：升空尾焰、棕榈枝叶、银瀑、仙女棒共用的轻量粒子池，画成顺着速度方向的短光痕。 */
export type Spark = {
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  age: number; life: number
  r: number; g: number; b: number
  gravity: number; drag: number
  /** 光痕长度（秒）：尾端 = 当前位置 - 速度 × streak。 */
  streak: number
  seed: number
}

export function stepSpark(spark: Spark, dt: number): boolean {
  if (!(dt > 0)) return spark.age < spark.life
  spark.age += dt
  const keep = Math.exp(-spark.drag * dt)
  spark.vx *= keep
  spark.vz *= keep
  spark.vy = spark.vy * keep - spark.gravity * dt
  spark.x += spark.vx * dt
  spark.y += spark.vy * dt
  spark.z += spark.vz * dt
  return spark.age < spark.life
}

export function createSparkSystem(scene: THREE.Scene, capacity: number, texture: THREE.Texture) {
  const sparks: Spark[] = []
  const linePositions = new Float32Array(capacity * 6)
  const lineColors = new Float32Array(capacity * 6)
  const headPositions = new Float32Array(capacity * 3)
  const headColors = new Float32Array(capacity * 3)
  const attribute = (array: Float32Array) => new THREE.BufferAttribute(array, 3).setUsage(THREE.DynamicDrawUsage)
  const lineGeometry = new THREE.BufferGeometry()
  lineGeometry.setAttribute('position', attribute(linePositions))
  lineGeometry.setAttribute('color', attribute(lineColors))
  const headGeometry = new THREE.BufferGeometry()
  headGeometry.setAttribute('position', attribute(headPositions))
  headGeometry.setAttribute('color', attribute(headColors))
  const shared = { vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } as const
  const lines = new THREE.LineSegments(lineGeometry, new THREE.LineBasicMaterial(shared))
  const heads = new THREE.Points(headGeometry, new THREE.PointsMaterial({ ...shared, map: texture, size: 0.34, sizeAttenuation: true }))
  for (const object of [lines, heads]) {
    object.frustumCulled = false
    object.renderOrder = 3
    object.geometry.setDrawRange(0, 0)
    scene.add(object)
  }

  return {
    /** 容量用满时丢弃新火花，绝不无限增长。 */
    emit(spark: Spark) { if (sparks.length < capacity) sparks.push(spark) },
    step(dt: number) {
      for (let i = sparks.length - 1; i >= 0; i--) {
        if (stepSpark(sparks[i], dt)) continue
        sparks[i] = sparks[sparks.length - 1]
        sparks.pop()
      }
    },
    render(time: number) {
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i]
        const left = Math.max(0, 1 - s.age / s.life)
        const light = Math.sqrt(left) * (0.65 + 0.35 * Math.sin(time * 37 + s.seed * 91))
        // 逐项写入，避免每帧为每颗火花创建临时数组。
        const l = i * 6
        const h = i * 3
        const r = s.r * light, g = s.g * light, b = s.b * light
        linePositions[l] = headPositions[h] = s.x
        linePositions[l + 1] = headPositions[h + 1] = s.y
        linePositions[l + 2] = headPositions[h + 2] = s.z
        linePositions[l + 3] = s.x - s.vx * s.streak
        linePositions[l + 4] = s.y - s.vy * s.streak
        linePositions[l + 5] = s.z - s.vz * s.streak
        lineColors[l] = headColors[h] = r
        lineColors[l + 1] = headColors[h + 1] = g
        lineColors[l + 2] = headColors[h + 2] = b
      }
      lineGeometry.setDrawRange(0, sparks.length * 2)
      headGeometry.setDrawRange(0, sparks.length)
      for (const geometry of [lineGeometry, headGeometry]) {
        // 只上传正在使用的那一段。
        const used = sparks.length * (geometry === lineGeometry ? 6 : 3)
        for (const item of [geometry.attributes.position, geometry.attributes.color] as THREE.BufferAttribute[]) {
          item.clearUpdateRanges()
          item.addUpdateRange(0, Math.max(3, used))
          item.needsUpdate = true
        }
      }
    },
    get count() { return sparks.length },
    clear() {
      sparks.length = 0
      lineGeometry.setDrawRange(0, 0)
      headGeometry.setDrawRange(0, 0)
    },
  }
}
