import { terrain, type World, type Patch } from './layout'
import { bounds, signedDistance, smooth, d2, clamp, type P } from './math'
export interface Grid {
  xs: Float32Array
  zs: Float32Array
  position: Float32Array
  signal: Float32Array
  tags: Uint8Array
  index: Uint32Array
}
type Cell = { patches: Patch[]; tracks: [P, P, number][] }
function field(w: World) {
  const c = w.config,
    { n, relief } = terrain(c.seed)
  const cells = new Map<number, Cell>()
  const key = (x: number, z: number) => Math.floor(x / 2) + 512 * Math.floor(z / 2)
  function insert(a: P, b: P, pad: number, fn: (cell: Cell) => void) {
    for (
      let i = Math.floor((Math.min(a[0], b[0]) - pad) / 2);
      i <= Math.floor((Math.max(a[0], b[0]) + pad) / 2);
      i++
    )
      for (
        let j = Math.floor((Math.min(a[1], b[1]) - pad) / 2);
        j <= Math.floor((Math.max(a[1], b[1]) + pad) / 2);
        j++
      ) {
        const k = i + 512 * j,
          cell = cells.get(k) ?? { patches: [], tracks: [] }
        fn(cell)
        cells.set(k, cell)
      }
  }
  for (const p of w.patches) {
    const b = bounds(p.polygon)
    insert([b.x, b.z], [b.X, b.Z], 0.58, (cell) => cell.patches.push(p))
  }
  for (const road of w.roads)
    for (const track of road.tracks) {
      for (let i = 1; i < track.length; i++)
        insert(track[i - 1], track[i], c.track / 2 + 0.32, (cell) =>
          cell.tracks.push([track[i - 1], track[i], i])
        )
    }
  return (x: number, z: number, data: Float32Array, i: number, tags: Uint8Array) => {
    const cell = cells.get(key(x, z))
    let scar = 0,
      track = 0,
      groove = 0,
      cut = 0
    const noise = n(x * 2.4, z * 2.4),
      grain = n(x * 7, z * 7),
      soil = n(x / 1.4, z / 1.4)
    if (cell) {
      for (const p of cell.patches) {
        const d = signedDistance(x, z, p.polygon)
        if (d > 0.48) continue
        if (d < 0.14) tags[i / 4] = p.id
        const mask = smooth(0.32, -0.27, d + noise * 0.17 + grain * 0.06)
        const strength =
          mask * (1 - 0.49 * p.erosion) * clamp(0.99 + 0.24 * soil + 0.19 * noise + 0.17 * n(x + 71, z))
        if (strength <= scar) continue
        scar = strength
        cut = mask * p.depth * (1 - p.erosion * 0.42)
        if (p.teeth) {
          const u = (x - p.center[0]) * Math.cos(p.angle) - (z - p.center[1]) * Math.sin(p.angle)
          const f = (u / p.width) * 8
          const delta = ((f - Math.floor(f) - 0.5) * p.width) / 8
          groove =
            Math.abs(f) < 4
              ? mask *
                Math.exp((-delta * delta) / 0.0026) *
                smooth(-0.7, 0.08, n(x * 0.93, z * 0.93) + 0.21 * noise - p.erosion * 0.27)
              : 0
          cut += groove * p.groove
        }
      }
      let td = Infinity,
        tread = 0
      for (const [a, b, k] of cell.tracks) {
        const q = d2(x, z, a, b)
        if (q < td) {
          td = q
          const dx = b[0] - a[0],
            dz = b[1] - a[1]
          const u = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))
          tread = Math.cos((k + u) * 13 + noise * 0.3)
        }
      }
      track =
        smooth(0.14, -0.12, Math.sqrt(td) - c.track / 2 + noise * 0.065) *
        clamp(0.82 + soil * 0.32 + grain * 0.21 + tread * 0.14)
    }
    const h =
      relief(x, z) +
      (0.065 * soil + 0.029 * noise + 0.013 * grain) * (1 - 0.48 * scar - 0.5 * track) -
      cut -
      0.044 * track
    // Ecological patches, gently suppressed on exposed ridges.
    const cover = clamp(
      0.5 +
        0.45 * n(41 + x / 8, z / 8) +
        0.28 * n(x / 2.7, z / 2.7) +
        0.19 * soil +
        0.16 * noise -
        0.023 * h
    )
    data[i] = scar
    data[i + 1] = track
    data[i + 2] = groove
    data[i + 3] = cover
    return h
  }
}
// Nonuniform tensor grid with denser axes through worked areas. No T-junctions.
export function buildGrid(w: World): Grid {
  const c = w.config,
    h = c.size / 2,
    edge = h + c.margin,
    sample = field(w)
  const extent = bounds(w.patches.flatMap((p) => p.polygon))
  function axis(min: number, max: number) {
    const a: number[] = []
    for (
      let x = -edge;
      x < edge;
      x += Math.abs(x) > h + 2 ? 0.185 : x < min - 1 || x > max + 1 ? 0.105 : 0.05
    )
      a.push(x)
    if (edge - a[a.length - 1] < 0.02) a.pop()
    return new Float32Array([...a, edge])
  }
  const xs = axis(extent.x, extent.X),
    zs = axis(extent.z, extent.Z),
    nx = xs.length,
    nz = zs.length,
    N = nx * nz
  const position = new Float32Array(N * 3),
    signal = new Float32Array(N * 4),
    tags = new Uint8Array(N),
    index = new Uint32Array((nx - 1) * (nz - 1) * 6)
  let t = 0
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      let id = i + nx * j
      position[3 * id] = xs[i]
      position[3 * id + 1] = sample(xs[i], zs[j], signal, 4 * id, tags)
      position[3 * id + 2] = zs[j]
      if (i + 1 < nx && j + 1 < nz) {
        index[t++] = id
        index[t++] = id + nx
        index[t++] = id + 1
        index[t++] = id + 1
        index[t++] = id + nx
        index[t++] = id + nx + 1
      }
    }
  return { xs, zs, position, signal, tags, index }
}
function cell(a: Float32Array, x: number) {
  let lo = 0,
    hi = a.length - 1
  while (hi > lo + 1) {
    let m = (hi + lo) >> 1
    if (a[m] <= x) lo = m
    else hi = m
  }
  return lo
}
// Barycentric interpolation on precisely the two indexed triangles.
export function ground(g: Grid, x: number, z: number, channel = -1) {
  const { xs, zs } = g,
    i = cell(xs, x),
    j = cell(zs, z),
    l = xs.length
  let u = clamp((x - xs[i]) / (xs[i + 1] - xs[i])),
    v = clamp((z - zs[j]) / (zs[j + 1] - zs[j]))
  const s = channel < 0 ? 3 : 4,
    a = channel < 0 ? g.position : g.signal,
    k = (j * l + i) * s + (channel < 0 ? 1 : channel)
  return u + v <= 1
    ? a[k] * (1 - u - v) + a[k + s] * u + a[k + l * s] * v
    : a[k + s + l * s] * (u + v - 1) + a[k + s] * (1 - v) + a[k + l * s] * (1 - u)
}
