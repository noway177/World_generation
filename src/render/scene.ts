import * as T from 'three'
import type { Flight } from '../camera'
import type { World } from '../world/layout'
import type { Grid } from '../world/surface'
import type { Batch } from '../world/assets'
import type { textures } from './maps'
import { lighting, atmosphere } from './light'
import { overlay } from './overlay'
import { makeNavigationPreview, makePreview } from './preview'
import vertexShader from './world.vert?raw'
import fragmentShader from './world.frag?raw'
export type Built = { world: World; grid: Grid; batches: Batch[] }
export function prepare(config: World['config'], fit = false): Promise<Built> {
  const worker = new Worker(new URL('../world/worker.ts', import.meta.url), { type: 'module' })
  return new Promise((resolve, reject) => {
    worker.onerror = (e) => {
      worker.terminate()
      reject(Error(e.message))
    }
    worker.onmessage = ({ data }) => {
      worker.terminate()
      if (data.error) reject(Error(data.error))
      else resolve(data)
    }
    worker.postMessage({ config, fit })
  })
}
function target(n: number, shadow: boolean) {
  const t = new T.WebGLRenderTarget(n, n, { minFilter: T.LinearFilter, magFilter: T.LinearFilter })
  t.depthTexture = new T.DepthTexture(n, n, T.UnsignedIntType)
  if (shadow) {
    t.depthTexture.compareFunction = T.LessEqualCompare
    t.depthTexture.magFilter = t.depthTexture.minFilter = T.LinearFilter
  }
  return t
}
const attr = (a: Float32Array, n = 3) => new T.BufferAttribute(a, n)
export function assemble(r: T.WebGLRenderer, data: Built, maps: Awaited<ReturnType<typeof textures>>) {
  const { world: w, grid: g, batches } = data
  const scene = new T.Scene(),
    c = w.config,
    debug = overlay(w, g),
    sky = lighting(c)
  const environment = atmosphere(r, sky.sun)
  const edge = c.size / 2 + c.margin
  const sunCam = new T.OrthographicCamera(
    -edge * 1.21,
    edge * 1.21,
    edge * 1.21,
    -edge * 1.21,
    1,
    edge * 4
  )
  sunCam.position.copy(sky.sun).multiplyScalar(edge * 2)
  sunCam.lookAt(0, 0, 0)
  sunCam.updateMatrixWorld()
  const topCam = new T.OrthographicCamera(-edge, edge, edge, -edge, 1, 120)
  topCam.position.set(0, 60, 0)
  topCam.up.set(0, 0, -1)
  topCam.lookAt(0, 0, 0)
  topCam.updateMatrixWorld()
  const n = Math.min(8192, r.capabilities.maxTextureSize),
    shadow = target(n, true),
    top = target(Math.min(4096, n), false)
  const rings = new T.DataTexture(
    new Float32Array([Array(36).fill([0, 0]), ...w.patches.map((p) => p.polygon)].flat(2)),
    36,
    1 + w.patches.length,
    T.RGFormat,
    T.FloatType
  )
  rings.needsUpdate = true
  const uniforms = {
    environment: { value: environment.texture },
    atlas: { value: maps.alb },
    details: { value: maps.detail },
    sun: { value: sky.sun },
    wet: { value: c.moisture },
    extent: { value: edge },
    seed: { value: c.seed % 211 },
    sunVP: {
      value: new T.Matrix4().multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse),
    },
    shadowTex: { value: null as T.Texture | null },
    shadowPitch: { value: 1 / n },
    canopy: { value: null as T.Texture | null },
    bounce: { value: null as T.Texture | null },
    mode: { value: 0 },
    rings: { value: rings },
    pickId: { value: 0 },
  }
  function material(name: string) {
    return new T.ShaderMaterial({
      name,
      uniforms,
      defines: { [name.toUpperCase()]: 1 },
      glslVersion: T.GLSL3,
      vertexShader,
      fragmentShader,
      side: T.DoubleSide,
    })
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', attr(g.position))
  geo.setAttribute('signal', attr(g.signal, 4))
  geo.setAttribute('tag', new T.BufferAttribute(g.tags, 1))
  geo.setIndex(new T.BufferAttribute(g.index, 1))
  geo.computeVertexNormals()
  const soil = new T.Mesh(geo, material('ground'))
  soil.name = 'podzol'
  scene.add(soil)
  const mats = { leaf: material('leaf'), rock: material('rock'), wood: material('wood') }
  const assets = new T.Group()
  for (const b of batches) {
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', attr(b.position))
    geom.setAttribute('uv', attr(b.uv, 2))
    geom.setAttribute('color', attr(b.color))
    geom.setIndex(new T.BufferAttribute(b.index, 1))
    geom.computeVertexNormals()
    const m = new T.InstancedMesh(geom, mats[b.material], b.transforms.length / 16)
    m.instanceMatrix = new T.InstancedBufferAttribute(b.transforms, 16)
    m.instanceColor = new T.InstancedBufferAttribute(b.tints, 3)
    m.name = b.name
    m.frustumCulled = false
    assets.add(m)
  }
  scene.add(assets)
  function bake() {
    r.setClearColor(0, 0)
    uniforms.shadowTex.value = uniforms.bounce.value = uniforms.canopy.value = null
    const depth = new T.MeshDepthMaterial({ side: T.DoubleSide })
    scene.overrideMaterial = depth
    r.setRenderTarget(shadow)
    r.render(scene, sunCam)
    scene.overrideMaterial = null
    depth.dispose()
    uniforms.mode.value = 1
    uniforms.shadowTex.value = shadow.depthTexture
    r.setRenderTarget(top)
    r.render(scene, topCam)
    uniforms.mode.value = 0
    uniforms.bounce.value = top.texture
    uniforms.canopy.value = top.depthTexture
    r.setRenderTarget(null)
  }
  bake()
  let preview: ReturnType<typeof makePreview> | undefined
  let navigation: ReturnType<typeof makeNavigationPreview> | undefined
  let displayTriangles = 0
  function draw(camera: T.Camera, balanced = false, moving = false) {
    r.setRenderTarget(null)
    r.setClearColor(0xb8d2e3, 1)
    scene.background = environment.texture
    const navigationMode = balanced && moving
    const display = navigationMode
      ? (navigation ??= makeNavigationPreview(soil, assets, g.xs.length, g.zs.length))
      : balanced && (preview ??= makePreview(assets))
    if (display) {
      assets.visible = false
      scene.add(display.group)
    }
    if (navigationMode) {
      soil.visible = false
      uniforms.mode.value = 5
    }
    try {
      r.render(scene, camera)
      displayTriangles = r.info.render.triangles
    } finally {
      if (display) {
        scene.remove(display.group)
        assets.visible = true
      }
      if (navigationMode) {
        soil.visible = true
        uniforms.mode.value = 0
      }
      scene.background = null
    }
    r.autoClear = false
    r.render(debug.scene, camera)
    r.autoClear = true
  }
  function dispose() {
    navigation?.dispose()
    preview?.dispose()
    for (const s of [debug.scene, scene])
      s.traverse((obj) => {
        if (obj instanceof T.Mesh) {
          obj.geometry.dispose()
          obj.material.dispose()
          if (obj instanceof T.InstancedMesh) obj.dispose()
        }
      })
    environment.dispose()
    shadow.dispose()
    top.dispose()
    rings.dispose()
  }
  return {
    ...data,
    flightPlan: null as Flight | null,
    r,
    scene,
    sky,
    topCam,
    debug,
    soil,
    assets,
    uniforms,
    draw,
    displayTriangles: () => displayTriangles,
    instanceCounts: () => ({
      complete: batches.reduce((count, batch) => count + batch.transforms.length / 16, 0),
      preview: preview?.instanceCount,
    }),
    dispose,
  }
}
export type Stage = ReturnType<typeof assemble>
