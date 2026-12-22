import { png } from './png'
import { strToU8, zipSync } from 'fflate'
import { ground } from '../world/surface'
import type { Stage } from '../render/scene'
import { footprint, meta, type Pose } from '../camera'
import { ortho, type Frame } from '../render/capture'
import type { P } from '../world/math'

export type Files = Record<string, Uint8Array>
export const json = (a: unknown) => strToU8(JSON.stringify(a, null, 2))
export function npy(a: Uint8Array | Float32Array, w: number, h: number) {
  const header =
    "{'descr': '" +
    (a instanceof Float32Array ? '<f4' : '|u1') +
    "', 'fortran_order': False, 'shape': (" +
    h +
    ', ' +
    w +
    '), }'
  const bytes = new Uint8Array(128 + a.byteLength)
  bytes.set([147, 78, 85, 77, 80, 89, 1, 0, 118, 0])
  bytes.set(strToU8(header.padEnd(117) + '\n'), 10)
  bytes.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), 128)
  return bytes
}
function palette(s: Stage, ids: Uint8Array, w: number, h: number) {
  const colors = [[0, 0, 0], ...s.world.patches.map((p) => p.color)]
  const a = new Uint8Array(ids.length * 4)
  for (let i = 0; i < ids.length; i++) {
    const c = colors[ids[i]]
    a[i * 4] = c[0]
    a[i * 4 + 1] = c[1]
    a[i * 4 + 2] = c[2]
    a[i * 4 + 3] = 255
  }
  return png(a, w, h)
}
export function registry(s: Stage, poses: Pose[]) {
  const w = s.world
  const xyz = ([x, z]: P) => [x, ground(s.grid, x, z), z]
  return {
    schema: 'poquet-world/1',
    engine: 'three r180, WebGL2',
    units: 'metre',
    axes: 'XYZ = East, Up, -North. Local origin at plot centre, height datum 0. Planar pairs are [X,Z].',
    orientation:
      'angle in radians from +Z toward +X. incidence in degrees relative to road. Gauge axis to axis.',
    id: '0 background. One row per instance. Polygon rings implicitly closed. RLE = [row,x_start,length], row 0 at top.',
    config: w.config,
    flight: s.flightPlan
      ? {
          ...s.flightPlan,
          altitudeMode: 'fixed',
          altitudeY: poses[0].center[1],
          aglReference: 'first-pose',
        }
      : { source: 'import' },
    sampling: {
      rgbMSAA: s.r.capabilities.maxSamples >= 4 ? 4 : 1,
      labels: 'center',
      depth: 'center',
      jitter: false,
    },
    terrain: {
      columns: s.grid.xs.length,
      rows: s.grid.zs.length,
      triangles: s.grid.index.length / 3,
      materials: ['burned_ground_01', 'brown_mud_rocks_01', 'forest_ground_04', 'leafy_grass'],
    },
    light: { ...s.sky, sun: s.sky.sun.toArray() },
    obstacles: w.obstacles,
    roads: w.roads,
    patches: w.patches.map((p) => ({
      ...p,
      centerXYZ: xyz(p.center),
      polygonXYZ: p.polygon.map(xyz),
      boxXYZ: p.box.map(xyz),
    })),
    assets: s.batches.map((b) => ({
      recipe: b.name,
      material: b.material,
      instances: b.transforms.length / 16,
      triangles: b.index.length / 3,
    })),
    poses: poses.map(meta),
    footprintsXZ: poses.map((p) => footprint(s.grid, p)),
  }
}
export async function frameFiles(s: Stage, p: Pose, f: Frame): Promise<Files> {
  const { width: w, height: h } = p.k
  return {
    'camera.json': json(meta(p)),
    'rgb.png': await png(f.rgba, w, h),
    'depth_m.npy': npy(f.depth, w, h),
    'visible.npy': npy(f.visible, w, h),
    'amodal.npy': npy(f.amodal, w, h),
    'visible.png': await palette(s, f.visible, w, h),
    'amodal.png': await palette(s, f.amodal, w, h),
    'amodal_rows.json': strToU8(JSON.stringify(f.spans)),
  }
}
export async function rasterFiles(s: Stage, pitch = 0.05) {
  const { dtm, dsm, ids, n, pitch: step } = ortho(s, pitch)
  return {
    'dtm_m.npy': npy(dtm, n, n),
    'dsm_m.npy': npy(dsm, n, n),
    'ids.npy': npy(ids, n, n),
    'ids.png': await palette(s, ids, n, n),
    'grid.json': json({
      width: n,
      height: n,
      step,
      axes: 'col +X, row +Z',
      pixel00_XZ: [((1 - n) * step) / 2, ((1 - n) * step) / 2],
      elevation: 'Y metres',
    }),
  }
}
export function zip(files: Files) {
  return zipSync(files, { level: 0 })
}
export function download(file: Uint8Array, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([file as Uint8Array<ArrayBuffer>], {
      type: name.endsWith('.zip') ? 'application/zip' : 'application/json',
    })
  )
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}
