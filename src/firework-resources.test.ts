import * as THREE from 'three'
import { describe, expect, it, vi } from 'vitest'
import { disposeFireworkGroupResources } from './firework-resources'

describe('firework GPU resource disposal', () => {
  it('disposes ribbon Mesh geometry and material as well as point clouds', () => {
    const group = new THREE.Group()
    const ribbonGeometry = new THREE.BufferGeometry()
    const ribbonMaterial = new THREE.MeshBasicMaterial()
    const pointsGeometry = new THREE.BufferGeometry()
    const pointsMaterial = new THREE.PointsMaterial()
    const texture = new THREE.Texture()
    pointsMaterial.map = texture
    const ribbonGeometryDispose = vi.spyOn(ribbonGeometry, 'dispose')
    const ribbonMaterialDispose = vi.spyOn(ribbonMaterial, 'dispose')
    const pointsGeometryDispose = vi.spyOn(pointsGeometry, 'dispose')
    const pointsMaterialDispose = vi.spyOn(pointsMaterial, 'dispose')
    const textureDispose = vi.spyOn(texture, 'dispose')

    group.add(new THREE.Mesh(ribbonGeometry, ribbonMaterial))
    group.add(new THREE.Points(pointsGeometry, pointsMaterial))
    group.add(new THREE.Mesh(ribbonGeometry, ribbonMaterial))
    group.add(new THREE.Points(new THREE.BufferGeometry(), pointsMaterial))

    disposeFireworkGroupResources(group)

    expect(ribbonGeometryDispose).toHaveBeenCalledTimes(1)
    expect(ribbonMaterialDispose).toHaveBeenCalledTimes(1)
    expect(pointsGeometryDispose).toHaveBeenCalledTimes(1)
    expect(pointsMaterialDispose).toHaveBeenCalledTimes(1)
    expect(textureDispose).toHaveBeenCalledTimes(1)
  })
})

describe('共享贴图', () => {
  it('释放烟花组时保留多组共用的贴图', () => {
    const texture = new THREE.Texture()
    texture.userData.shared = true
    let disposed = false
    texture.addEventListener('dispose', () => { disposed = true })
    const group = new THREE.Group()
    group.add(new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ map: texture })))
    disposeFireworkGroupResources(group)
    expect(disposed).toBe(false)
  })
})
