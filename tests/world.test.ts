import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Vector3, Matrix4 } from 'three'
import { initial } from '../src/world/config'
import { generate, direction, type World } from '../src/world/layout'
import { rad, conflict, dist, signedDistance, type Poly } from '../src/world/math'
import { buildGrid, ground } from '../src/world/surface'
import { populate } from '../src/world/assets'
import {
  calibration,
  flight,
  flightDefaults,
  fitFlight,
  importODM,
  meta,
  native,
  perspective,
} from '../src/camera'
const world = generate(initial),
  g = buildGrid(world)
function verify(w: World) {
  const { config: c, patches: ps, roads, obstacles } = w
  assert.equal(ps.length, c.count)
  assert.equal(roads.length, c.paths)
  assert.equal(obstacles.filter((o) => o.kind === 'stump').length, c.stumps)
  assert.equal(new Set(ps.map((p) => p.id)).size, c.count)
  assert.equal(new Set(ps.map((p) => p.color.join(','))).size, c.count)
  assert(ps.every((p) => Math.max(...p.color) >= 150))
  assert.equal(ps.filter((p) => p.teeth === 8).length, Math.floor(ps.length / 2))
  if (ps.length >= 6) for (const s of [-1, 0, 1]) assert(ps.some((p) => p.side === s))
  for (const [i, r] of roads.entries()) {
    for (const o of obstacles) assert(!conflict(o.shape, r.body))
    for (const road of roads.slice(0, i)) assert(!conflict(r.body, road.body))
    assert(!conflict(...r.ribbons))
    for (const [j, p] of r.tracks[0].entries())
      assert(Math.abs(dist(p, r.tracks[1][j]) - c.gauge) < 1e-7)
  }
  for (const [i, p] of ps.entries()) {
    const road = roads[p.path],
      a = direction(road.line, p.station),
      ang = Math.abs(p.incidence)
    assert(Math.abs(p.angle - a - p.incidence * rad) < 1e-9)
    assert(p.length >= 0.85 * c.length && p.length <= 1.09 * c.length)
    if (p.side === 0) {
      assert.equal(ang, 0)
      assert(p.width < c.gauge - c.track)
      assert.deepEqual(p.center, road.line[p.station])
      for (const v of p.polygon) assert(signedDistance(...v, road.body) < 0)
    } else {
      assert.equal(Math.sign(p.incidence), p.side)
      assert((ang >= 20 && ang <= 50) || ang === 90)
      assert(!conflict(p.polygon, road.body))
      assert(p.width > 0.85 * c.width && p.width < 1.09 * c.width)
    }
    assert(p.depth >= 0.01 && p.depth <= 0.022)
    if (p.teeth) assert(p.groove >= 0.01 && p.groove <= 0.02)
    assert(p.id === i + 1 && p.polygon.length === 36)
    assert(signedDistance(...p.center, p.polygon) < 0)
    for (const v of p.polygon) assert(signedDistance(...v, p.box) < 1e-6)
    for (const q of ps.slice(0, i)) assert(!conflict(p.polygon, q.polygon, 0.31))
    for (const o of obstacles) assert(!conflict(p.polygon, o.shape))
    for (const r of roads) for (const t of r.ribbons) assert(!conflict(p.polygon, t, 0.05))
  }
}
test('30 poquets, 50 souches, angles, chenilles, largeurs et véritables polygones', () => {
  verify(world)
  assert(world.patches.some((p) => Math.abs(p.incidence) === 90))
  assert(
    world.patches.filter((p) => p.side && Math.abs(p.incidence) !== 90).length >
      world.patches.filter((p) => p.side).length / 2
  )
})
test('Détection des intersections, inclusions et marges sur anneaux concaves', () => {
  const a: Poly = [
    [0, 0],
    [4, 0],
    [4, 1],
    [1, 1],
    [1, 4],
    [0, 4],
  ]
  assert(
    !conflict(a, [
      [2, 2],
      [3, 3],
      [2, 3],
    ])
  )
  assert(
    conflict(a, [
      [0.2, 0.2],
      [0.6, 0.3],
      [0.6, 0.5],
    ])
  )
  assert(
    conflict(a, [
      [-1, 2],
      [3, 2],
      [3, 2.1],
      [-1, 2.1],
    ])
  )
  assert(
    conflict(
      a,
      [
        [1.2, 2],
        [2, 3],
        [1.2, 3],
      ],
      0.21
    )
  )
})
test('Seeds, nombres, largeur des chenilles et nombre de passages variables', () => {
  for (const [seed, count, paths] of [
    [3, 30, 3],
    [1, 23, 2],
    [832, 35, 4],
    [91, 26, 5],
    [12, 9, 2],
    [2026, 31, 3],
  ])
    verify(generate({ ...initial, seed, count, paths, track: 0.6 }))
})
function digest(arrays: ArrayBufferView[]) {
  const h = createHash('sha256')
  for (const a of arrays) h.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength))
  return h.digest('hex')
}
test('Reproduction intégrale des sommets, attributs, silhouettes et transformations', () => {
  const w = generate({ ...initial }),
    other = buildGrid(w)
  assert.deepEqual(w, world)
  assert.equal(digest(Object.values(g)), digest(Object.values(other)))
  const meshes = (data: typeof g) =>
    populate(w, data).flatMap((b) => [b.position, b.uv, b.index, b.color, b.transforms, b.tints])
  assert.equal(digest(meshes(g)), digest(meshes(other)))
  assert.notDeepEqual(generate({ ...initial, seed: 68 }).obstacles, w.obstacles)
})
test('Le champ scarifié suit les instances et les sillons suivent le grand axe', () => {
  for (const p of world.patches) {
    const cs = Math.cos(p.angle),
      sn = Math.sin(p.angle)
    const sample = (u: number, v: number, channel: number) =>
      ground(g, p.center[0] + u * cs + v * sn, p.center[1] - u * sn + v * cs, channel)
    assert(sample(0, 0, 0) > 0.18)
    let on = 0,
      off = 0
    for (let j = -15; j <= 15; j++)
      for (let k = -4; k < 4; k++) {
        on += sample(((k + 0.5) * p.width) / 8, j * 0.1, 2)
        off += sample((k * p.width) / 8, j * 0.1, 2)
      }
    assert(p.teeth ? on > off * 4 : on === 0)
  }
})
test('Caméra rectifiée, altitude fixe, recouvrement, matrices GL/CV et reprojection multivue', () => {
  const { poses } = flight(g, { ...flightDefaults, lines: 2, shots: 3 })
  assert.equal(poses.length, 6)
  assert(Math.abs(native.fx - 3666.68) < 0.01)
  for (const [i, p] of poses.entries()) {
    const [x, y, z] = p.center
    if (i === 0) assert(Math.abs(y - ground(g, x, z) - 55) < 1e-8)
    assert.equal(y, poses[0].center[1])
    if (i % 3) {
      const stride = (55 * native.height * (1 - flightDefaults.along)) / native.fy
      assert(Math.abs(Math.abs(z - poses[i - 1].center[2]) - stride) < 1e-8)
    }
    const camera = perspective(p),
      cv = new Matrix4().fromArray(meta(p).worldToCameraCV)
    assert(camera.getWorldDirection(new Vector3()).distanceTo(new Vector3(0, -1, 0)) < 1e-9)
    for (const {
      center: [u, v],
    } of world.patches) {
      const p3 = new Vector3(u, ground(g, u, v), v),
        q = p3.clone().project(camera),
        s = p3.clone().applyMatrix4(cv)
      assert(
        Math.abs(((q.x + 1) * native.width) / 2 - 0.5 - ((native.fx * s.x) / s.z + native.cx)) < 1e-6
      )
      assert(
        Math.abs(((1 - q.y) * native.height) / 2 - 0.5 - ((native.fy * s.y) / s.z + native.cy)) < 1e-6
      )
      assert(q.unproject(camera).distanceTo(p3) < 1e-8)
    }
  }
  assert.throws(() => flight(g, { ...flightDefaults, agl: 130 }))
  const fitted = fitFlight(g, { ...flightDefaults, agl: 140 }, flightDefaults)
  assert(fitted.agl > 55 && fitted.agl < 140)
  assert.equal(flight(g, fitted).poses.length, 3)
  assert.throws(() => flight(g, { ...fitted, agl: fitted.agl + 0.5 }))
})
test('Conversion WebODM ENU et Rodrigues, sans altérer la focale', () => {
  const [p] = importODM({
    origin: [100, 200, 10],
    cameras: { M: calibration },
    shots: {
      features: [
        {
          properties: {
            filename: 'test',
            camera: 'v2 M',
            rotation: [Math.PI, 0, 0],
            translation: [101, 202, 65],
          },
        },
      ],
    },
  })
  assert(new Vector3(...p.center).distanceTo(new Vector3(1, 55, -2)) < 1e-8)
  assert.deepEqual(p.k, native)
  assert(
    perspective(p)
      .getWorldDirection(new Vector3())
      .distanceTo(new Vector3(0, -1, 0)) < 1e-8
  )
})

import { png } from '../src/export/png'
import { unzlibSync } from 'fflate'
test('PNG RGB à trois canaux sans conversion de couleurs', async () => {
  const bytes = await png(
    new Uint8Array([90, 130, 24, 255, 45, 255, 98, 255, 1, 4, 5, 255, 2, 3, 4, 255]),
    2,
    2
  )
  assert.equal(bytes[25], 2)
  const data = unzlibSync(bytes.subarray(41, bytes.length - 16))
  assert.deepEqual([...data], [1, 90, 130, 24, 211, 125, 74, 1, 1, 4, 5, 1, 255, 255])
})
