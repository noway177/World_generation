import * as T from 'three'
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import type { Stage } from '../render/scene'
import { groundColor } from '../render/capture'
import { ground } from '../world/surface'
import { random } from '../world/math'
import { strToU8 } from 'fflate'

// Keep geometry unchanged. Bake the world-space soil shader to a portable
// base colour map and substitute standard glTF materials for custom shaders.
export async function mesh(s: Stage, n = 4096) {
  const scene = new T.Scene(),
    span = s.world.config.size + 2 * s.world.config.margin
  const tex = new T.DataTexture(groundColor(s, n) as Uint8Array<ArrayBuffer>, n, n)
  tex.colorSpace = T.SRGBColorSpace
  tex.flipY = false
  tex.needsUpdate = true
  const uv = new Float32Array((2 * s.grid.position.length) / 3)
  for (let i = 0; i < uv.length / 2; i++) {
    uv[i * 2] = 0.5 + s.grid.position[i * 3] / span
    uv[i * 2 + 1] = 0.5 + s.grid.position[i * 3 + 2] / span
  }
  const geo = new T.BufferGeometry(),
    soil = s.soil.geometry
  geo.setAttribute('position', soil.getAttribute('position'))
  geo.setAttribute('normal', soil.getAttribute('normal'))
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  geo.setIndex(soil.index)
  const root = new T.Mesh(geo, new T.MeshStandardMaterial({ map: tex, roughness: 0.87 }))
  root.name = 'Sol'
  scene.add(root)
  async function textured(name: string) {
    const load = async (suffix: string) => {
      const t = await new T.TextureLoader().loadAsync('/maps/' + name + '_' + suffix + '.jpg')
      t.flipY = false
      t.wrapS = t.wrapT = T.RepeatWrapping
      return t
    }
    const [map, normalMap, roughnessMap] = await Promise.all(['Diffuse', 'nor_gl', 'arm'].map(load))
    map.colorSpace = T.SRGBColorSpace
    return new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      map,
      normalMap,
      roughnessMap,
    })
  }
  const mats = {
    leaf: new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.78 }),
    rock: await textured('rock_ground_02'),
    wood: await textured('bark_brown_02'),
  }
  for (const [i, child] of s.assets.children.entries()) {
    const src = child as T.InstancedMesh
    const kind = s.batches[i].material
    // glTF COLOR_0 is bounded. Preserve its HDR multiplier in the
    // instancing extension, without touching any attribute of the live world.
    const portable = src.geometry.clone()
    const colors = portable.getAttribute('color')
    let gain = 1
    for (const v of colors.array) gain = Math.max(gain, v)
    for (let j = 0; j < colors.array.length; j++) colors.array[j] /= gain
    if (kind !== 'leaf') {
      portable.computeTangents()
      const tangents = portable.getAttribute('tangent'),
        normal = portable.getAttribute('normal')
      for (let j = 0; j < tangents.count; j++) {
        const v = new T.Vector3().fromBufferAttribute(tangents, j)
        if (v.lengthSq() > 0.98) continue
        const n = new T.Vector3().fromBufferAttribute(normal, j)
        v.set(Math.abs(n.x) < 0.9 ? 1 : 0, Math.abs(n.x) < 0.9 ? 0 : 1, 0)
          .cross(n)
          .normalize()
        tangents.setXYZW(j, v.x, v.y, v.z, 1)
      }
    }
    const obj = new T.InstancedMesh(portable, mats[kind], src.count)
    obj.name = src.name
    obj.instanceMatrix = src.instanceMatrix
    obj.instanceColor = new T.InstancedBufferAttribute(new Float32Array(src.instanceColor!.array), 3)
    for (let j = 0; j < obj.instanceColor.array.length; j++) obj.instanceColor.array[j] *= gain
    scene.add(obj)
  }
  const bytes = await new GLTFExporter().parseAsync(scene, { binary: true, onlyVisible: false })
  return new Uint8Array(bytes as ArrayBuffer)
}
// Stratified surface sample. The terrain gets half the samples. The remaining
// quota is distributed by transformed bounding area to avoid losing the twigs.
export function points(s: Stage, count = 300000) {
  const header = strToU8(
    'ply\nformat binary_little_endian 1.0\ncomment metres Y up\nelement vertex ' +
      count +
      '\nproperty float x\nproperty float y\nproperty float z\nend_header\n'
  )
  const xyz = new Float32Array(count * 3),
    r = random(s.world.config.seed + 683)
  const h = s.grid.xs.at(-1)!
  let row = 0
  for (; row < Math.ceil(count / 2); row++) {
    const x = r(-h, h),
      z = r(-h, h)
    xyz.set([x, ground(s.grid, x, z), z], 3 * row)
  }
  let total = 0
  const m = new T.Matrix4(),
    size = new T.Vector3()
  function area(o: T.InstancedMesh, i: number) {
    o.getMatrixAt(i, m)
    size.setFromMatrixScale(m).multiply(o.geometry.boundingBox!.getSize(tmp))
    return size.x * size.y + size.z * (size.x + size.y)
  }
  const tmp = new T.Vector3(),
    a = new T.Vector3(),
    b = a.clone(),
    c = a.clone()
  const objs = s.assets.children as T.InstancedMesh[]
  for (const o of objs) {
    o.geometry.computeBoundingBox()
    for (let i = 0; i < o.count; i++) total += area(o, i)
  }
  const stride = total / (count - row)
  let next = r(0, stride),
    sum = 0
  for (const o of objs) {
    const pos = o.geometry.getAttribute('position'),
      idx = o.geometry.index!
    for (let j = 0; j < o.count; j++) {
      sum += area(o, j)
      while (next < sum && row < count) {
        const k = 3 * Math.floor(r(0, idx.count / 3)),
          u = Math.sqrt(r()),
          v = r()
        a.fromBufferAttribute(pos, idx.getX(k))
        b.fromBufferAttribute(pos, idx.getX(k + 1))
        c.fromBufferAttribute(pos, idx.getX(k + 2))
        a.multiplyScalar(1 - u)
          .addScaledVector(b, u * (1 - v))
          .addScaledVector(c, u * v)
          .applyMatrix4(m)
        a.toArray(xyz, 3 * row++)
        next += stride
      }
    }
  }
  const file = new Uint8Array(header.length + xyz.byteLength)
  file.set(header)
  file.set(new Uint8Array(xyz.buffer), header.length)
  return file
}
