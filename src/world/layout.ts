import { createNoise2D } from 'simplex-noise'
import {
  type P,
  type Poly,
  local,
  dist,
  rad,
  random,
  conflict,
  bounds,
  simple,
  signedDistance,
} from './math'
import { type Config, resolve } from './config'
export type Obstacle = { kind: 'stump' | 'boulder'; center: P; radius: number; shape: Poly }
export type Path = { line: Poly; tracks: [Poly, Poly]; ribbons: [Poly, Poly]; body: Poly }
export type Patch = {
  id: number
  center: P
  angle: number
  incidence: number
  width: number
  length: number
  side: -1 | 0 | 1
  type: 'central' | 'lateral'
  path: number
  station: number
  polygon: Poly
  box: Poly
  erosion: number
  depth: number
  teeth: number
  groove: number
  color: number[]
}
export type World = { config: Config; obstacles: Obstacle[]; roads: Path[]; patches: Patch[] }
export function terrain(seed: number) {
  const n = createNoise2D(random(seed + 115))
  const relief = (x: number, z: number) =>
    6.65 * n(x / 62, z / 62) +
    1.43 * n(x / 28, z / 28) +
    0.45 * n(x / 10, z / 10) +
    0.12 * n(x / 3.6, z / 3.6)
  return { n, relief }
}
function obstacles(c: Config) {
  const r = random(c.seed + 42),
    out: Obstacle[] = []
  for (let i = 0; i < c.stumps + Math.round(18 * c.stones); i++) {
    let center: P,
      kind: Obstacle['kind'] = i < c.stumps ? 'stump' : 'boulder',
      radius = kind === 'stump' ? r(0.38, 0.6) : r(0.48, 1.07)
    const h = c.size / 2 - radius
    let trials = 0
    do {
      if (trials++ > 500) throw Error('Densité des obstacles trop forte')
      center = [r(-h, h), r(-h, h)]
    } while (out.some((o) => dist(o.center, center) < radius + o.radius + 0.4))
    const shape = Array.from({ length: 16 }, (_, j) => local(center, (j * Math.PI) / 8, radius, 0))
    out.push({ center, kind, radius, shape })
  }
  return out
}
export function direction(line: Poly, i: number) {
  const a = line[Math.max(0, i - 1)],
    b = line[Math.min(line.length - 1, i + 1)]
  return Math.atan2(b[0] - a[0], b[1] - a[1])
}
function offset(line: Poly, d: number) {
  return line.map((p, i) => local(p, direction(line, i), d, 0))
}
function ribbon(line: Poly, d: number, w: number) {
  return offset(line, d - w / 2).concat(offset(line, d + w / 2).reverse())
}
// Dynamic programming on successive cross-sections. State includes heading to
// penalize turns. A smoothed candidate is accepted only after polygon checks.
function plan(c: Config, obs: Obstacle[], attempt: number) {
  const half = c.size / 2,
    reach = (c.gauge + c.track) / 2,
    N = Math.round((c.size - 6) / 2)
  const step = 0.38,
    dz = (c.size - 6) / N,
    cols = Math.floor((c.size - 6) / step)
  const r = random(c.seed + 8555 + attempt),
    roads: Path[] = [],
    { relief } = terrain(c.seed)
  const slope = r(-0.21, 0.21),
    phase = r(0, 6.28),
    gap = c.spacing + Math.min(4, attempt * 0.45)
  const base = r(-2, 2) - ((c.paths - 1) * gap) / 2
  for (let k = 0; k < c.paths; k++) {
    const ideal = base + k * gap,
      prev = roads.at(-1)?.line
    const w = cols * 7,
      back = new Int32Array((N + 1) * w)
    let last = new Float64Array(w)
    for (let j = 0; j <= N; j++) {
      const z = 3 - half + dz * j,
        target = ideal + z * slope + Math.sin(z * 0.115 + phase) * 1.28 + Math.sin(z * 0.24 + k) * 0.35
      const next = new Float64Array(w).fill(Infinity)
      for (let i = 0; i < cols; i++) {
        const x = 3 - half + i * step
        if (Math.abs(x - target) > 11 || (prev && x < prev[j * 4][0] + 2 * reach + 1.1)) continue
        let clear = 100
        for (const o of obs) {
          if (Math.abs(z - o.center[1]) > 6) continue
          clear = Math.min(clear, Math.hypot(x - o.center[0], z - o.center[1]) - o.radius - reach)
        }
        if (clear < 0.54) continue
        const grade =
          Math.abs(relief(x + 1, z) - relief(x - 1, z)) + Math.abs(relief(x, z + 1) - relief(x, z - 1))
        const cost = 0.29 * (x - target) ** 2 + grade * 2.4 + 0.65 / (clear + 0.1)
        for (let a = -3; a <= 3; a++) {
          if (i - a < 0 || i - a >= cols) continue
          const idx = i * 7 + a + 3
          for (let b = Math.max(-3, a - 1); b <= Math.min(3, a + 1); b++) {
            const from = (i - a) * 7 + b + 3,
              v = last[from] + cost + 0.36 * a * a + 2.9 * (b - a) ** 2
            if (v < next[idx]) {
              next[idx] = v
              back[j * w + idx] = from
            }
          }
        }
      }
      last = next
    }
    let id = last.indexOf(Math.min(...last))
    if (!Number.isFinite(last[id])) return
    const xs: number[] = []
    for (let j = N; j >= 0; j--) {
      xs[j] = 3 - half + Math.floor(id / 7) * step
      id = back[j * w + id]
    }
    const line: Poly = []
    for (let i = 0; i <= 4 * N; i++) {
      const j = Math.min(N - 1, i >> 2),
        t = i / 4 - j
      const m = (xs[j + 1] - (xs[j - 1] ?? xs[j])) / 2,
        u = ((xs[j + 2] ?? xs[j + 1]) - xs[j]) / 2
      line.push([
        xs[j] + t * (m + t * ((3 - 2 * t) * (xs[j + 1] - xs[j]) - (2 - t) * m - (1 - t) * u)),
        3 - half + (dz * i) / 4,
      ])
    }
    const body = ribbon(line, 0, reach * 2)
    if (
      !simple(body) ||
      obs.some((o) => conflict(body, o.shape, 0.06)) ||
      roads.some((other) => conflict(other.body, body, 0.3))
    )
      return
    const ribbons: [Poly, Poly] = [
      ribbon(line, -c.gauge / 2, c.track),
      ribbon(line, c.gauge / 2, c.track),
    ]
    if (!ribbons.every(simple) || conflict(...ribbons)) return
    roads.push({ line, body, tracks: [offset(line, -c.gauge / 2), offset(line, c.gauge / 2)], ribbons })
  }
  return roads
}
function place(c: Config, obs: Obstacle[], roads: Path[], attempt: number) {
  const r = random(c.seed + 13013 + attempt),
    patches: Patch[] = []
  function tryOne(path: number, j: number, side: Patch['side'], right: boolean) {
    const line = roads[path].line,
      a = direction(line, j)
    const l = c.length * r(0.86, 1.08),
      w = side ? c.width * r(0.86, 1.08) : (c.gauge - c.track) * r(0.69, 0.85)
    const incidence = side * (right ? 90 : r(21, 49)),
      angle = a + rad * incidence
    const span = l * Math.abs(Math.sin(rad * incidence)) + w * Math.abs(Math.cos(rad * incidence))
    const center = local(line[j], a, side * ((c.gauge + c.track + span) / 2 + r(0.25, 0.82)), 0)
    const corners: Poly = [
      [-w / 2, -l / 2],
      [w / 2, -l / 2],
      [w / 2, l / 2],
      [-w / 2, l / 2],
    ]
    const rough = r(0.035, 0.165),
      uv: Poly = []
    for (let i = 0; i < 4; i++) {
      const [x, z] = corners[i],
        [u, v] = corners[(i + 1) % 4],
        n = i % 2 ? 12 : 6
      for (let k = 0; k < n; k++) {
        const trim = k ? 0 : r(0.06, 0.21)
        uv.push([
          x + ((u - x) * k) / n + r(-rough, rough) - Math.sign(x) * trim,
          z + ((v - z) * k) / n + r(-rough, rough) - Math.sign(z) * trim,
        ])
      }
    }
    const b = bounds(uv),
      polygon = uv.map(([u, v]) => local(center, angle, u, v))
    const box: Poly = [
      [b.x, b.z],
      [b.X, b.z],
      [b.X, b.Z],
      [b.x, b.Z],
    ].map(([x, z]) => local(center, angle, x, z))
    if (
      !simple(polygon) ||
      polygon.some(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) > c.size / 2 - 0.45)
    )
      return
    if (
      obs.some((o) => conflict(polygon, o.shape, 0.12)) ||
      patches.some((o) => conflict(polygon, o.polygon, 0.32))
    )
      return
    for (const [i, road] of roads.entries()) {
      if (i === path && !side) {
        if (
          polygon.some((v) => signedDistance(...v, road.body) >= 0) ||
          road.ribbons.some((q) => conflict(polygon, q, 0.055))
        )
          return
      } else if (conflict(polygon, road.body, 0.09)) return
    }
    const id = patches.length + 1
    const color = [(id * 97) % 256, (id * 173 + 71) % 256, (id * 59 + 81) % 256]
    // Red is a permutation modulo 256. Raising green or blue cannot introduce collisions.
    if (Math.max(...color) < 150) color[1 + (id % 2)] = 215
    patches.push({
      id,
      center,
      angle,
      width: w,
      length: l,
      incidence,
      side,
      type: side ? 'lateral' : 'central',
      path,
      station: j,
      polygon,
      box,
      erosion: r(0.05, 0.54) + c.age * 0.011,
      depth: r(0.013, 0.021),
      teeth: 0,
      groove: 0,
      color,
    })
  }
  const slots = roads
    .flatMap(({ line }, path) => {
      const picks = []
      for (let j = Math.floor(r(8, 17)); j < line.length - 7; j += Math.round(r(14, 19)))
        picks.push({ j, path, score: r(), side: r() < 0.5 ? -1 : 1 })
      return picks
    })
    .sort((a, b) => a.score - b.score)
  const n = Math.min(c.count, Math.max(1, Math.round(c.count * 0.36)))
  for (let round = 0; round < 9 && patches.length < n; round++) {
    for (const s of slots) {
      const j = s.j + (round ? Math.round(r(-4, 4)) : 0)
      tryOne(s.path, j, 0, false)
      if (patches.length === n) break
    }
  }
  for (let round = 0; round < 12 && patches.length < c.count; round++) {
    for (const s of slots) {
      for (const side of [s.side, -s.side]) {
        if (patches.length === c.count) break
        const cross =
          r() < 0.14 || (!patches.some((p) => Math.abs(p.incidence) === 90) && patches.length >= n + 4)
        tryOne(s.path, s.j + Math.round(r(-3, 3)), side as 1 | -1, cross)
      }
    }
  }
  const count = patches.length
  if (count !== c.count) return count
  const crossCount = patches.filter((p) => Math.abs(p.incidence) === 90).length
  if (count >= 12 && (!crossCount || crossCount >= (count - n) / 2)) return
  if (
    !patches.some((p) => p.side === 0) ||
    (count >= 6 && [-1, 1].some((side) => !patches.some((p) => p.side === side)))
  )
    return
  for (const { p } of patches
    .map((p) => ({ p, key: r() }))
    .sort((a, b) => a.key - b.key)
    .slice(0, Math.floor(count / 2))) {
    p.teeth = 8
    p.groove = r(0.011, 0.02)
  }
  return patches
}
function layoutWorld(c: Config, fit: boolean): World | undefined {
  let best: World | undefined
  for (let layout = 0; layout < 6; layout++) {
    const obs = obstacles({ ...c, seed: c.seed + layout * 73939 })
    for (let attempt = 0; attempt < 35; attempt++) {
      const roads = plan(c, obs, attempt)
      if (!roads) continue
      let count = c.count
      while (count > (best?.patches.length ?? 0)) {
        const patches = place({ ...c, count }, obs, roads, attempt)
        if (Array.isArray(patches)) {
          best = { config: { ...c, count }, obstacles: obs, roads, patches }
          if (count === c.count) return best
          break
        }
        if (!fit) break
        // Retry with the capacity observed on these roads, recalculating the central/lateral split.
        count = patches ?? count - 1
      }
    }
  }
  return best
}
export function generate(config: Config, fit = false): World {
  const c = resolve(config)
  let world = layoutWorld(c, fit)
  if (fit && !world) {
    const spacing = Math.min(c.spacing, (c.size - 10) / (c.paths - 1))
    if (spacing < c.spacing) world = layoutWorld({ ...c, spacing }, true)
    if (!world) {
      let low = 0,
        high = c.stumps - 1
      while (low <= high) {
        const stumps = Math.floor((low + high) / 2)
        const candidate = layoutWorld({ ...c, spacing, stumps }, true)
        if (candidate) {
          world = candidate
          low = stumps + 1
        } else high = stumps - 1
      }
    }
  }
  if (world) {
    // Replay an adjusted count in normal search order for deterministic registry reuse.
    if (world.config.count !== c.count) return generate(world.config)
    return world
  }
  throw Error('Aucune disposition valide. Agrandir le terrain ou réduire la densité.')
}
