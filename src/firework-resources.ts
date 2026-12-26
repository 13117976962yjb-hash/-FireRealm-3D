import * as THREE from 'three'

/** Dispose every GPU resource owned by a firework group exactly once.
 * Ribbon trails are Mesh objects; omitting Mesh here leaks their geometry/material on every burst.
 */
export function disposeFireworkGroupResources(group: THREE.Group): void {
  const disposedGeometries = new Set<THREE.BufferGeometry>()
  const disposedMaterials = new Set<THREE.Material>()
  const disposedTextures = new Set<THREE.Texture>()
  group.traverse(object => {
    if (!(object instanceof THREE.Points || object instanceof THREE.LineSegments || object instanceof THREE.Mesh)) return
    if (!disposedGeometries.has(object.geometry)) {
      disposedGeometries.add(object.geometry)
      object.geometry.dispose()
    }
    const materials = Array.isArray(object.material) ? object.material : [object.material]
    for (const material of materials) {
      if (disposedMaterials.has(material)) continue
      disposedMaterials.add(material)
      if (material instanceof THREE.PointsMaterial && material.map && !material.map.userData.shared && !disposedTextures.has(material.map)) {
        disposedTextures.add(material.map)
        material.map.dispose()
      }
      material.dispose()
    }
  })
}
