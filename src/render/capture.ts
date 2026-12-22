import * as T from 'three'
import { perspective, type Pose } from '../camera'
import type { Stage } from './scene'
import { bounds } from '../world/math'

export function flip(a: Uint8Array, w: number, h: number) {
  const row = w * 4,
    line = new Uint8Array(row)
  for (let j = 0; j < h / 2; j++) {
    const i = j * row,
      k = (h - 1 - j) * row
    line.set(a.subarray(i, i + row))
    a.copyWithin(i, k, k + row)
    a.set(line, k)
  }
  return a
}
function target(s: Stage, w: number, h: number) {
  if (Math.max(w, h) > s.r.capabilities.maxTextureSize || w < 1 || h < 1)
    throw Error('Résolution non prise en charge')
  return new T.WebGLRenderTarget(w, h, {
    count: 2,
    samples: 0,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    generateMipmaps: false,
  })
}
function reset(s: Stage, t: T.WebGLRenderTarget) {
  s.assets.visible = true
  s.soil.geometry.setDrawRange(0, Infinity)
  s.uniforms.mode.value = 0
  s.uniforms.pickId.value = 0
  s.r.setRenderTarget(null)
  t.dispose()
}
function read(s: Stage, t: T.WebGLRenderTarget, camera: T.Camera, mode: number, depth: boolean) {
  const { r, uniforms, scene } = s,
    w = t.width,
    h = t.height
  r.setClearColor(0, 0)
  r.setRenderTarget(t)
  uniforms.mode.value = mode
  r.render(scene, camera)
  function pixels(i: number) {
    const a = new Uint8Array(4 * w * h)
    r.readRenderTargetPixels(t, 0, 0, w, h, a, undefined, i)
    return flip(a, w, h)
  }
  const rgba = pixels(0),
    ids = new Uint8Array(w * h)
  if (mode === 2)
    for (let j = 0; j < ids.length; j++) {
      ids[j] = rgba[4 * j + 3]
      rgba[4 * j + 3] = 255
    }
  return { rgba, ids, depth: depth ? new Float32Array(pixels(1).buffer) : new Float32Array(0) }
}
// The projected full patch is rendered on the actual indexed terrain, alone.
// Only restrict the draw range and the readback region, never the projection.
function amodal(s: Stage, t: T.WebGLRenderTarget, cam: T.Camera) {
  const { grid: g, world, soil, r, uniforms } = s,
    w = t.width,
    h = t.height
  const ids = new Uint8Array(w * h),
    spans: Record<number, number[][]> = {}
  s.assets.visible = false
  uniforms.mode.value = 3
  const m = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
  const q = new T.Vector3()
  for (const p of world.patches) {
    const rows = (spans[p.id] = [] as number[][])
    const b = bounds(p.polygon),
      nx = g.xs.length
    const a = g.zs.findIndex((z) => z > b.z - 0.23),
      end = g.zs.findIndex((z) => z > b.Z + 0.23)
    const left = g.xs.findIndex((x) => x > b.x - 0.23),
      right = g.xs.findIndex((x) => x > b.X + 0.23)
    let x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0,
      clipped = false
    for (let j = a; j <= end; j++)
      for (let i = left; i <= right; i++) {
        q.fromArray(g.position, (nx * j + i) * 3).applyMatrix4(m)
        const x = ((1 + q.x) * w) / 2,
          y = ((1 + q.y) * h) / 2
        if (q.z < -1 || q.z > 1) clipped = true
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
    const x = clipped ? 0 : Math.max(0, Math.floor(x0) - 1),
      y = clipped ? 0 : Math.max(0, Math.floor(y0) - 1)
    const dx = clipped ? w : Math.min(w, Math.ceil(x1) + 1) - x,
      dy = clipped ? h : Math.min(h, Math.ceil(y1) + 1) - y
    if (dx <= 0 || dy <= 0) continue
    soil.geometry.setDrawRange(a * (nx - 1) * 6, (end - a) * (nx - 1) * 6)
    uniforms.pickId.value = p.id
    r.setRenderTarget(t)
    r.render(s.scene, cam)
    const chunk = new Uint8Array(dx * dy * 4)
    r.readRenderTargetPixels(t, x, y, dx, dy, chunk)
    for (let j = dy - 1; j >= 0; j--) {
      const row = h - 1 - y - j
      let start = -1
      for (let i = 0; i <= dx; i++) {
        if (i < dx && chunk[4 * (j * dx + i)] === p.id) {
          if (start < 0) start = i + x
          const index = row * w + x + i
          if (ids[index] === 0) ids[index] = p.id
        } else if (start >= 0) {
          rows.push([row, start, i + x - start])
          start = -1
        }
      }
    }
  }
  return { ids, spans }
}
export function capture(s: Stage, p: Pose) {
  const cam = perspective(p),
    t = target(s, p.k.width, p.k.height)
  try {
    const visible = read(s, t, cam, 2, true)
    // Coverage sampling only for colour. The centre sample of the original MRT
    // remains authoritative for labels and depth (no jitter or lens shift).
    if (s.r.capabilities.maxSamples >= 4) {
      const aa = new T.WebGLRenderTarget(t.width, t.height, { samples: 4 })
      try {
        visible.rgba = read(s, aa, cam, 0, false).rgba
      } finally {
        s.r.setRenderTarget(null)
        aa.dispose()
      }
    }
    const full = amodal(s, t, cam)
    return {
      rgba: visible.rgba,
      depth: visible.depth,
      visible: visible.ids,
      amodal: full.ids,
      spans: full.spans,
    }
  } finally {
    reset(s, t)
  }
}
export type Frame = ReturnType<typeof capture>
export function ortho(s: Stage, pitch: number) {
  const size = s.world.config.size,
    n = Math.round(size / pitch),
    t = target(s, n, n)
  const camera = s.topCam.clone()
  camera.left = camera.bottom = -size / 2
  camera.right = camera.top = size / 2
  camera.updateProjectionMatrix()
  try {
    const dsm = read(s, t, camera, 2, true).depth
    s.assets.visible = false
    const { ids, depth: dtm } = read(s, t, camera, 2, true)
    for (let i = 0; i < ids.length; i++) {
      dsm[i] = 60 - dsm[i]
      dtm[i] = 60 - dtm[i]
    }
    return { dtm, dsm, ids, n, pitch: size / n }
  } finally {
    reset(s, t)
  }
}
export function groundColor(s: Stage, n: number) {
  const t = target(s, n, n)
  try {
    s.assets.visible = false
    return read(s, t, s.topCam, 4, false).rgba
  } finally {
    reset(s, t)
  }
}
