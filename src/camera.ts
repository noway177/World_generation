import * as T from 'three'
import { ground, type Grid } from './world/surface'
import { dist, type P, type Poly } from './world/math'
export const calibration = {
  source: 'DJI M3E / calibration de référence',
  width: 5280,
  height: 3956,
  focal_x: 0.6944474059095661,
  focal_y: 0.6944474059095661,
  c_x: -0.003273442463847927,
  c_y: -0.011600597202760807,
  k1: -0.10183770006532804,
  k2: -0.0012277391141826037,
  p1: -0.0004469340255479779,
  p2: 0.0002149426209260981,
  k3: -0.016503044623595788,
}
export type Brown = Omit<typeof calibration, 'source'>
export function rectify(c: Brown) {
  const { width, height } = c,
    d = Math.max(width, height)
  return {
    width,
    height,
    fx: c.focal_x * d,
    fy: c.focal_y * d,
    cx: (width - 1) / 2 + c.c_x * d,
    cy: (height - 1) / 2 + c.c_y * d,
  }
}
export type Intrinsics = ReturnType<typeof rectify>
export const native = rectify(calibration)
export const flightDefaults = { agl: 55, along: 0.9, across: 0.9, lines: 1, shots: 3, k: native }
export type Flight = typeof flightDefaults
export type Pose = {
  key: string
  center: [number, number, number]
  quaternion: [number, number, number, number]
  k: Intrinsics
  sourceBrown?: Brown
}
export function scaleK(
  k: Intrinsics,
  width: number,
  height = Math.round((k.height * width) / k.width)
) {
  const sx = width / k.width,
    sy = height / k.height
  return {
    width,
    height,
    fx: k.fx * sx,
    fy: k.fy * sy,
    cx: (k.cx + 0.5) * sx - 0.5,
    cy: (k.cy + 0.5) * sy - 0.5,
  }
}
export function perspective(p: Pose) {
  const cam = new T.PerspectiveCamera(
    (2 * Math.atan(p.k.height / (2 * p.k.fy)) * 180) / Math.PI,
    p.k.width / p.k.height,
    0.5,
    500
  )
  const { width: w, height: h, fx, fy, cx, cy } = p.k,
    n = cam.near
  cam.position.fromArray(p.center)
  cam.quaternion.fromArray(p.quaternion).normalize()
  cam.projectionMatrix.makePerspective(
    (-(cx + 0.5) * n) / fx,
    ((w - cx - 0.5) * n) / fx,
    ((cy + 0.5) * n) / fy,
    (-(h - cy - 0.5) * n) / fy,
    n,
    cam.far
  )
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
  cam.updateMatrixWorld(true)
  return cam
}
export function meta(p: Pose) {
  const c = perspective(p),
    { fx, fy, cx, cy } = p.k
  return {
    ...p,
    model: 'rectified-pinhole',
    K: [
      [fx, 0, cx],
      [0, fy, cy],
      [0, 0, 1],
    ],
    matrixLayout: 'column-major',
    cameraToWorld: c.matrixWorld.toArray(),
    worldToCameraGL: c.matrixWorldInverse.toArray(),
    worldToCameraCV: new T.Matrix4().makeScale(1, -1, -1).multiply(c.matrixWorldInverse).toArray(),
    projectionGL: c.projectionMatrix.toArray(),
    near: c.near,
    far: c.far,
    pixelCenter00: [0, 0],
    depth: 'float32, metres along positive CV Z, 0 = no return',
  }
}
export function nadir(g: Grid, x = 0, z = 0, agl = 55, k = native, key = 'nadir'): Pose {
  return {
    key,
    k,
    center: [x, ground(g, x, z) + agl, z],
    quaternion: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2],
  }
}
export function footprint(g: Grid, p: Pose) {
  const cam = perspective(p),
    eye = cam.position,
    limit = g.xs.at(-1)!
  return [
    [-1, 1],
    [1, 1],
    [1, -1],
    [-1, -1],
  ].map(([u, v]): P => {
    const d = new T.Vector3(u, v, 1).unproject(cam).sub(eye).normalize()
    if (d.y >= 0) throw Error('Champ dirigé hors du sol')
    let l = 0,
      h = 0
    function signed(t: number) {
      const x = eye.x + d.x * t,
        z = eye.z + d.z * t
      if (Math.max(Math.abs(x), Math.abs(z)) > limit)
        throw Error('Le champ sort du terrain. Augmenter la marge ou réduire le vol.')
      return eye.y + d.y * t - ground(g, x, z)
    }
    while (signed(h) > 0) {
      l = h
      h += 0.25
    }
    for (let j = 0; j < 17; j++) {
      const m = (l + h) / 2
      if (signed(m) > 0) l = m
      else h = m
    }
    return [eye.x + d.x * h, eye.z + d.z * h]
  })
}
export function flight(g: Grid, f: Flight) {
  if (
    f.along < 0 ||
    f.along >= 1 ||
    f.across < 0 ||
    f.across >= 1 ||
    f.lines < 1 ||
    f.shots < 1 ||
    ![f.lines, f.shots].every(Number.isInteger) ||
    f.agl <= 0 ||
    f.k.fx <= 0 ||
    f.k.fy <= 0
  )
    throw Error('Paramètres de vol invalides')
  const poses: Pose[] = [],
    fields: Poly[] = []
  const station = (x: number, z: number) => {
    const p = nadir(g, x, z, f.agl, f.k),
      field = footprint(g, p)
    return {
      p,
      field,
      width: Math.min(dist(field[0], field[1]), dist(field[2], field[3])),
      height: Math.min(dist(field[1], field[2]), dist(field[0], field[3])),
    }
  }
  function offsets(n: number, stride: (q: number) => number) {
    const vals: number[] = []
    if (n % 2) vals.push(0)
    for (const sign of [-1, 1]) {
      let q = 0
      for (let j = 0; j < Math.floor(n / 2); j++) {
        q += sign * stride(q) * (j === 0 && n % 2 === 0 ? 0.5 : 1)
        vals.push(q)
      }
    }
    return vals.sort((a, b) => a - b)
  }
  const lines = offsets(f.lines, (x) => station(x, 0).width * (1 - f.across))
  lines.forEach((x, i) => {
    const zs = offsets(f.shots, (z) => station(x, z).height * (1 - f.along))
    if (i % 2 === 0) zs.reverse()
    for (const z of zs) {
      const { p, field } = station(x, z)
      p.key = 'vue-' + String(poses.length + 1).padStart(4, '0')
      poses.push(p)
      fields.push(field)
    }
  })
  return { poses, fields }
}
export type WebODM = {
  origin: [number, number, number]
  cameras: Record<string, Brown>
  shots: {
    features: {
      properties: {
        camera: string
        translation: [number, number, number]
        rotation: [number, number, number]
        filename: string
      }
    }[]
  }
}
export function importODM(data: WebODM): Pose[] {
  const enuToWorld = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2)
  const cvToGL = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI)
  return data.shots.features.map(({ properties: a }) => {
    const sourceBrown = data.cameras[a.camera.replace(/^v2\s+/, '')] ?? data.cameras[a.camera]
    const k = rectify(sourceBrown)
    const v = new T.Vector3(...a.rotation),
      angle = v.length(),
      q = new T.Quaternion().setFromAxisAngle(v.normalize(), -angle)
    const t = new T.Vector3(...a.translation)
      .sub(new T.Vector3(...data.origin))
      .applyQuaternion(enuToWorld)
    return {
      key: a.filename,
      center: t.toArray(),
      quaternion: enuToWorld.clone().multiply(q).multiply(cvToGL).toArray(),
      k,
      sourceBrown,
    }
  })
}
