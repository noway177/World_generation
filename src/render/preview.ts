import * as T from 'three'

// Keep the original meshes for exports. Spatial batches let Three.js skip
// whole groups outside the camera view without thinning the visible scene.
export function makePreview(assets: T.Group) {
  const group = new T.Group()
  const matrix = new T.Matrix4()
  const color = new T.Color()
  const cellSize = 16
  let instanceCount = 0

  for (const object of assets.children) {
    if (!(object instanceof T.InstancedMesh)) continue
    const cells = new Map<string, number[]>()
    for (let i = 0; i < object.count; i++) {
      object.getMatrixAt(i, matrix)
      const x = Math.floor(matrix.elements[12] / cellSize)
      const z = Math.floor(matrix.elements[14] / cellSize)
      const key = object.count <= 48 ? 'all' : `${x},${z}`
      const cell = cells.get(key)
      if (cell) cell.push(i)
      else cells.set(key, [i])
    }
    for (const indices of cells.values()) {
      const batch = new T.InstancedMesh(object.geometry, object.material, indices.length)
      indices.forEach((source, destination) => {
        object.getMatrixAt(source, matrix)
        object.getColorAt(source, color)
        batch.setMatrixAt(destination, matrix)
        batch.setColorAt(destination, color)
      })
      batch.computeBoundingSphere()
      group.add(batch)
      instanceCount += batch.count
    }
  }

  return {
    group,
    instanceCount,
    dispose() {
      for (const object of group.children) (object as T.InstancedMesh).dispose()
    },
  }
}

// While the user moves the camera, render a sampled mesh and some of the
// dense foliage. All the original data remains available for the settled view.
export function makeNavigationPreview(soil: T.Mesh, assets: T.Group, columns: number, rows: number) {
  const group = new T.Group()
  const terrain = new T.BufferGeometry()
  const stride = 14
  const indices: number[] = []
  for (let z = 0; z < rows - 1; z += stride) {
    for (let x = 0; x < columns - 1; x += stride) {
      const nextX = Math.min(x + stride, columns - 1)
      const nextZ = Math.min(z + stride, rows - 1)
      const a = z * columns + x
      const b = nextZ * columns + x
      const c = z * columns + nextX
      const d = nextZ * columns + nextX
      indices.push(a, b, c, c, b, d)
    }
  }
  for (const [name, attribute] of Object.entries(soil.geometry.attributes))
    terrain.setAttribute(name, attribute)
  terrain.setIndex(indices)
  group.add(new T.Mesh(terrain, soil.material))

  const matrix = new T.Matrix4()
  const color = new T.Color()
  const batches: T.InstancedMesh[] = []
  for (const object of assets.children) {
    if (!(object instanceof T.InstancedMesh)) continue
    const density = object.name.startsWith('souche-') ? 1 : 0.032
    const count = Math.ceil(object.count * density)
    const batch = new T.InstancedMesh(object.geometry, object.material, count)
    for (let i = 0; i < count; i++) {
      const source = Math.floor(((i + 0.5) * object.count) / count)
      object.getMatrixAt(source, matrix)
      object.getColorAt(source, color)
      batch.setMatrixAt(i, matrix)
      batch.setColorAt(i, color)
    }
    batches.push(batch)
    group.add(batch)
  }
  return {
    group,
    dispose() {
      terrain.dispose()
      for (const batch of batches) batch.dispose()
    },
  }
}
