// Recipes in metres. Each shared mesh and each placement are generated before
// the first camera exists. Leaves are folded blades with true silhouettes.
import { Vector3 as V, Quaternion, Matrix4, Color, IcosahedronGeometry } from 'three'
import { ground, type Grid } from './surface'
import { terrain, type World } from './layout'
import { seasons } from './config'
import { random, clamp, smooth, local, dist, type P } from './math'
type Rand = ReturnType<typeof random>
const tau = Math.PI * 2,
  up = new V(0, 1, 0)
function color(hex: number, gain = 1) {
  return new Color(hex).multiplyScalar(gain)
}
function dir(a: number, h: number, l: number) {
  return new V(Math.cos(a) * l, h, Math.sin(a) * l)
}
export type Batch = {
  name: string
  material: 'leaf' | 'rock' | 'wood'
  position: Float32Array
  uv: Float32Array
  color: Float32Array
  index: Uint32Array
  transforms: Float32Array
  tints: Float32Array
}
class Model {
  pos: number[] = []
  uv: number[] = []
  rgb: number[] = []
  indices: number[] = []
  tr: number[] = []
  tint: number[] = []
  constructor(
    public name: string,
    public material: Batch['material']
  ) {}
  vertex(p: V, c: Color, u = 0, v = 0) {
    const i = this.pos.length / 3
    this.pos.push(p.x, p.y, p.z)
    this.rgb.push(c.r, c.g, c.b)
    this.uv.push(u, v)
    return i
  }
  // Tapered irregular bark, closed end grain and buttress flare.
  stick(a: V, b: V, r: number, s: number, c: Color, n = 5, cut = false, rand?: Rand) {
    const axis = b.clone().sub(a),
      len = axis.length(),
      q = new Quaternion().setFromUnitVectors(up, axis.normalize())
    const start = this.pos.length / 3
    for (let j = 0; j <= n; j++) {
      const angle = (tau * j) / n,
        t = dir(angle, 0, 1 + 0.09 * Math.sin(5 * angle) + 0.045 * Math.sin(7 * angle)).applyQuaternion(
          q
        )
      const ca = c.clone().multiplyScalar(0.88 + 0.15 * Math.cos(angle * 4))
      this.vertex(a.clone().addScaledVector(t, r), ca, j / n, 0)
      const v = b.clone().addScaledVector(t, s)
      if (rand) v.y += rand(-0.025, 0.025)
      this.vertex(v, c, j / n, len / Math.max(0.18, r * tau))
      const k = start + j * 2
      if (j) this.indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
    }
    if (cut) {
      const light = c.clone().lerp(color(0xbda68b), 0.59)
      const center = this.vertex(b, light, 0.5, 0.5)
      for (let i = 0; i < n; i++) {
        const j = start + i * 2 + 1
        const a = this.vertex(
          new V().fromArray(this.pos, j * 3),
          light,
          0.5 + Math.cos((tau * i) / n) * 0.4,
          0.5 + Math.sin((tau * i) / n) * 0.4
        )
        const d = this.vertex(
          new V().fromArray(this.pos, (j + 2) * 3),
          light,
          0.5 + Math.cos((tau * (i + 1)) / n) * 0.4,
          0.5 + Math.sin((tau * (i + 1)) / n) * 0.4
        )
        this.indices.push(center, d, a)
      }
    }
  }
  blade(a: V, angle: number, l: number, w: number, pitch: number, c: Color, grass = false) {
    const delta = dir(angle, pitch * l, l),
      side = dir(angle + Math.PI * 0.5, 0.08 * w, w)
    const middle = a.clone().addScaledVector(delta, 0.47)
    const tip = a.clone().add(delta)
    tip.y -= l * (grass ? 0.38 : 0.17)
    const dark = c.clone().multiplyScalar(grass ? 0.32 : 0.62)
    const i = this.vertex(a, dark, 0.5, 0)
    this.vertex(middle.clone().add(side), c, 0, 0.5)
    this.vertex(tip, c, 0.5, 1)
    this.vertex(middle.clone().sub(side), c, 1, 0.5)
    if (grass) this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3)
    else {
      middle.y -= w * 0.33
      this.vertex(middle, c.clone().multiplyScalar(0.81), 0.5, 0.5)
      const left = a.clone().lerp(tip, 0.22).addScaledVector(side, 0.79)
      const right = a.clone().lerp(tip, 0.22).addScaledVector(side, -0.79)
      this.vertex(left, c, 0.11, 0.22)
      this.vertex(right, c, 0.89, 0.22)
      this.indices.push(
        i,
        i + 5,
        i + 4,
        i + 5,
        i + 1,
        i + 4,
        i + 4,
        i + 1,
        i + 2,
        i,
        i + 4,
        i + 6,
        i + 6,
        i + 4,
        i + 3,
        i + 3,
        i + 4,
        i + 2
      )
    }
  }
  place(p: V, q: Quaternion, scale: V, c: Color) {
    new Matrix4().compose(p, q, scale).toArray(this.tr, this.tr.length)
    this.tint.push(c.r, c.g, c.b)
  }
  pack(): Batch {
    return {
      name: this.name,
      material: this.material,
      position: new Float32Array(this.pos),
      uv: new Float32Array(this.uv),
      color: new Float32Array(this.rgb),
      index: new Uint32Array(this.indices),
      transforms: new Float32Array(this.tr),
      tints: new Float32Array(this.tint),
    }
  }
}
function stone(r: Rand, i: number) {
  const m = new Model('granite-' + i, 'rock'),
    geo = new IcosahedronGeometry(1, i < 4 ? 0 : i < 8 ? 1 : 3),
    attr = geo.getAttribute('position')
  const cr = r(1, 5),
    skew = r(-0.26, 0.26)
  for (let j = 0; j < attr.count; j++) {
    const p = new V().fromBufferAttribute(attr, j),
      k =
        1 +
        0.138 * Math.sin(4 * p.z + cr) * Math.cos(3 * p.y + cr) +
        0.093 * Math.sin(5 * p.x + 3 * p.y)
    p.multiplyScalar(k)
    p.x += skew * p.y
    p.y = Math.min(0.83, p.y)
    const n = m.vertex(
      p,
      color(0xffffff, clamp(0.81 + p.y * 0.26, 0.48, 1.1)),
      p.x * 0.55 + 0.25 * p.y,
      p.z * 0.54 + 0.41 * p.y
    )
    m.indices.push(n)
  }
  geo.dispose()
  return m
}
function stump(r: Rand, i: number) {
  const m = new Model('souche-' + i, 'wood'),
    c = color(i === 1 ? 0x564f47 : 0xaaa196)
  const neck = dir(r(0, tau), 0.13, 0.035),
    top = neck.clone().add(dir(r(0, tau), r(0.16, 0.55), r(0.01, 0.1)))
  m.stick(new V(0, -0.18, 0), neck, 0.31, 0.183, c, 18)
  m.stick(neck, top, 0.185, 0.156, c, 18, true, r)
  for (let j = 0; j < 10; j++) {
    const a = r(0, tau),
      end = dir(a, -0.13, r(0.31, 0.49))
    m.stick(dir(a, 0.085, 0.115), end, 0.081, 0.026, c, 6)
    if (r() < 0.5)
      m.stick(
        top.clone().add(dir(a, -0.062, 0.15)),
        top.clone().add(dir(a, r(0.025, 0.16), 0.17)),
        0.025,
        0.004,
        c
      )
  }
  return m
}
function plant(
  r: Rand,
  i: number,
  kind: 'tremble' | 'bouleau' | 'aulne' | 'épilobe' | 'graminée' | 'chicot'
) {
  const wood = new Model(kind + '-' + i + '-bois', 'wood'),
    leaves = new Model(kind + '-' + i + '-feuilles', 'leaf')
  const bush = kind === 'aulne',
    herb = kind === 'épilobe',
    grass = kind === 'graminée',
    dead = kind === 'chicot'
  const c = color(kind === 'bouleau' ? 0xc5ba9b : dead ? 0x907f73 : 0x79644a)
  const leaf = (gain: number) => color(0xffffff, gain * r(0.63, 1.5))
  if (grass) {
    for (let j = 0; j < 29; j++) {
      const a = r(0, tau)
      leaves.blade(
        dir(a, -0.029, r(0.01, 0.104)),
        a + r(-0.5, 0.5),
        r(0.052, 0.21),
        r(0.003, 0.009),
        r(0.7, 2.5),
        leaf(1),
        true
      )
    }
  } else if (herb) {
    const leafStem = color(0x657539)
    for (let j = 0; j < 8; j++) {
      const a = r(0, tau),
        root = dir(a, -0.033, r(0.0, 0.16)),
        delta = dir(a, r(0.11, 0.32), r(0.05, 0.18))
      leaves.blade(root, a, delta.length() * 0.45, 0.009, 1.65, leaf(0.61), true)
      const t = leaves.vertex(root, leafStem)
      leaves.vertex(root.clone().add(delta), leafStem)
      leaves.vertex(root.clone().add(dir(a + 1.5, 0, 0.011)), leafStem)
      leaves.indices.push(t, t + 1, t + 2)
      for (let k = 0; k < 7; k++)
        leaves.blade(
          root.clone().addScaledVector(delta, k / 7),
          a + k * 2.39,
          r(0.06, 0.148),
          r(0.022, 0.053),
          r(-0.37, 0.66),
          leaf(0.65 + 0.066 * k)
        )
    }
  } else {
    const stems = bush ? 6 : 1
    for (let h = 0; h < stems; h++) {
      const root = dir(h * 2.4, -0.08, bush ? 0.05 : 0),
        end = dir(
          h * 2.4 + r(-0.4, 0.4),
          bush ? r(0.42, 0.95) : dead ? 4.8 : 2.6,
          bush ? r(0.1, 0.39) : r(0.08, 0.39)
        )
      const count = bush ? 5 : dead ? 20 : 17
      let from = root
      for (let j = 1; j <= count; j++) {
        const t = j / count,
          a = j * 2.4 + h * 2.4 + r(-0.5, 0.5)
        const p = root
          .clone()
          .lerp(end, t)
          .add(dir(a, 0, r(0, bush ? 0.015 : 0.042)))
        const radius = (dead ? 0.085 : bush ? 0.014 : 0.042) * (1.1 - t)
        wood.stick(from, p, radius + 0.004, radius, c, dead ? 8 : 5, j === count)
        from = p
        if (t < (bush ? 0.15 : dead ? 0.33 : 0.27)) continue
        const length =
          (bush ? 0.31 : dead ? 0.92 : kind === 'bouleau' ? 0.77 : 0.59) *
          r(0.53, 1.24) *
          (1.46 - 0.78 * t)
        const tip = p.clone().add(dir(a, r(0.26, 0.96) * length, length))
        wood.stick(p, tip, radius * 0.48, 0.003, c)
        const shoots = bush ? 3 : 6
        for (let k = 0; k < shoots; k++) {
          const f = (k + 1) / shoots,
            base = p.clone().lerp(tip, f),
            ang = a + (k % 2 ? 1 : -1) * r(0.55, 1.6)
          const terminus = base
            .clone()
            .add(dir(ang, r(0.02, 0.36) * (bush ? 0.43 : 1), r(0.14, 0.39) * (bush ? 0.52 : 1)))
          wood.stick(base, terminus, bush ? 0.004 : 0.008, 0.001, c, 3)
          if (dead) continue
          for (let b = 0; b < (bush ? 11 : 20); b++) {
            const joint = base.clone().lerp(terminus, r(0, 1))
            const x = joint.clone().add(dir(r(0, tau), r(-0.036, 0.036), r(0.003, 0.065)))
            const twig = wood.vertex(joint, c)
            wood.vertex(x, c)
            wood.vertex(joint.clone().add(new V(0.003, 0.003, 0.001)), c)
            wood.indices.push(twig, twig + 1, twig + 2)
            let size = r(0.047, 0.106) * (bush ? 0.77 : 1)
            leaves.blade(
              x,
              r(0, tau),
              size,
              size * r(0.28, 0.45),
              r(-0.87, 0.96),
              leaf(0.64 + 0.41 * t)
            )
          }
        }
      }
    }
  }
  return grass || herb ? [leaves] : dead ? [wood] : [wood, leaves]
}
export function populate(w: World, g: Grid) {
  const c = w.config,
    h = c.size / 2 + c.margin,
    r = random(c.seed + 412),
    { n } = terrain(c.seed),
    all: Model[] = []
  const variants = (count: number, fn: (i: number) => Model[]) =>
    Array.from({ length: count }, (_, i) => {
      const ms = fn(i)
      all.push(...ms)
      return ms
    })
  const rocks = variants(13, (i) => [stone(r, i)]),
    stumps = variants(6, (i) => [stump(r, i)])
  const plants = ['tremble', 'bouleau', 'aulne', 'épilobe', 'graminée', 'chicot'].map((kind) =>
    variants(5, (i) => plant(r, i, kind as Parameters<typeof plant>[2]))
  )
  const logs = variants(8, (i) => {
    const m = new Model('bois-mort-' + i, 'wood'),
      co = color(0xffffff)
    const tail = r(0.011, 0.042),
      sway = (t: number) =>
        new V(
          0.034 * Math.sin(i * 1.1 + t * 3.7) * Math.sin(Math.PI * t),
          t,
          0.027 * Math.cos(t * 5 + i) * Math.sin(Math.PI * t)
        )
    const segments = i < 4 ? 2 : 5
    for (let j = 0; j < segments; j++) {
      const t = j / segments,
        h = (j + 1) / segments
      m.stick(
        sway(t),
        sway(h),
        0.053 + (0.001 + tail - 0.052) * t,
        0.052 + (tail - 0.052) * h,
        co,
        i < 4 ? 4 : 7,
        j + 1 === segments
      )
    }
    if (i % 3)
      for (let j = 0; j < i + 1; j++) {
        const t = r(0.2, 0.93),
          a = r(0, tau)
        const base = sway(t),
          tip = dir(a, t + r(0.07, 0.27), r(0.055, 0.33))
        m.stick(base, tip, 0.014, 0.003, co, 4)
        if (i > 4)
          m.stick(
            tip.clone().lerp(base, 0.31),
            tip.clone().add(dir(a + 1, 0.074, 0.086)),
            0.005,
            0.001,
            co,
            3
          )
      }
    return [m]
  })
  const y = (x: number, z: number) => ground(g, x, z)
  const randP = (): P => [r(-h, h), r(-h, h)]
  const spin = (tilt = 0.035) =>
    new Quaternion()
      .setFromAxisAngle(up, r(0, tau))
      .multiply(new Quaternion().setFromAxisAngle(new V(1, 0, 0), r(-tilt, tilt)))
  const pick = (v: Model[][]) => v[Math.floor(r(0, v.length))]
  function rock([x, z]: P, size: number) {
    const k = size < 0.073 ? 0 : size < 0.24 ? 4 : 8
    const m = rocks[Math.floor(r(k, k + (k === 8 ? 5 : 4)))][0]
    m.place(
      new V(x, y(x, z) - size * 0.07, z),
      spin(0.42),
      new V(size, size * r(0.51, 1.19), size * r(0.57, 1.13)),
      color(r() < 0.5 ? 0xbaafa3 : 0xc6c4bd, r(0.48, 1.94))
    )
  }
  for (const {
    kind,
    center: [x, z],
    radius,
  } of w.obstacles) {
    if (kind === 'stump')
      pick(stumps)[0].place(
        new V(x, y(x, z), z),
        spin(0.17),
        new V(radius * 1.8, r(0.75, 1.32), radius * 1.8),
        color(0xffffff, r(0.62, 1.38))
      )
    else rock([x, z], radius * 0.79)
  }
  const area = 4 * h * h
  for (let i = 0; i < area * 2.25 * c.stones; i++) {
    const [x, z] = randP()
    rock([x, z], r(0.012, 0.065) + r() ** 16 * 0.23)
    if (r() < 0.15)
      for (let j = 0; j < 7; j++) rock([x + r(-0.37, 0.37), z + r(-0.37, 0.37)], r(0.022, 0.061))
  }
  function wood([x, z]: P, a: number, len: number, radius: number, crushed = false) {
    const p = new V(x, y(x, z) + radius * 0.5, z),
      [u, v] = local([x, z], a, 0, len)
    const d = new V(u, y(u, v) + radius * 0.43, v).sub(p),
      l = d.length(),
      s = radius / 0.052
    const model = logs[Math.floor(radius < 0.036 ? r(0, 4) : r(4, 8))][0]
    model.place(
      p,
      new Quaternion().setFromUnitVectors(up, d.normalize()).multiply(spin(0)),
      new V(s, l, s * (crushed ? 0.52 : 1)),
      color([0xc2b5a0, 0xe4ddd5, 0x765235, 0x9d8472, 0x855441][Math.floor(r(0, 5))], r(0.48, 1.19))
    )
  }
  for (let i = 0; i < area * 1.17 * c.slash; i++) {
    const [x, z] = randP(),
      a = r(0, tau),
      scale = r() ** 4,
      worked = ground(g, x, z, 0) + ground(g, x, z, 1)
    if (worked > 0.3 && scale > 0.16) continue
    const len = 0.21 + r(0, 0.48) + scale * 2.55
    wood([x, z], a, len, r(0.008, 0.022) + scale * 0.046)
    for (let j = 0; j < r(0, 5); j++)
      wood([x + r(-0.61, 0.61), z + r(-0.61, 0.61)], a + r(-1.44, 1.44), r(0.18, 1.2), r(0.006, 0.022))
  }
  for (const road of w.roads)
    for (const line of road.tracks)
      for (const p of line)
        if (r() < 0.39 * c.slash)
          wood(local(p, 0, r(-0.27, 0.27), 0), r(0, tau), r(0.11, 0.36), r(0.009, 0.026), true)
  for (const p of w.patches) {
    const loc = () => local(p.center, p.angle, r(-0.38, 0.38) * p.width, r(-0.43, 0.43) * p.length)
    for (let j = 0; j < 1 + 24 * c.stones; j++)
      rock(loc(), j === 0 ? r(0.2, 0.33) : j < 6 ? r(0.08, 0.15) : r(0.014, 0.059))
    for (let j = 0; j < 1 + 6 * c.slash; j++) wood(loc(), r(0, tau), r(0.13, 0.68), r(0.01, 0.034))
  }
  const day = seasons[c.season],
    factor =
      clamp((day - 90) / 65, 0.38, 1) * (0.62 + 0.58 * c.rain) * (0.8 + 0.07 * c.years) * c.plants
  function foliage(x: number, z: number, k: number, size: number) {
    const q = spin(0.13),
      s = new V(size * r(0.85, 1.19), size, size * r(0.88, 1.19)),
      v = new V(x, y(x, z), z)
    const hue =
      (day > 245 ? r(0.08, 0.26) : day < 135 ? r(0.135, 0.235) : r(0.198, 0.261)) +
      n(x / 3, z / 3) * 0.023 +
      c.tint
    const leaf = new Color().setHSL(hue, r(0.31, 0.612), r(0.215, 0.43) * (k === 4 ? 1.12 : 1), 'srgb')
    for (const m of pick(plants[k])) m.place(v, q, s, m.material === 'wood' ? color(0xffffff) : leaf)
  }
  for (let k = 0; k < 6; k++) {
    const density = [0.017, 0.014, 0.49, 3.68, 3.41, 0.004][k]
    for (let i = 0; i < area * density * (k === 5 ? 1 : factor); i++) {
      const [x, z] = randP(),
        cover = ground(g, x, z, 3),
        scar = ground(g, x, z, 0),
        track = ground(g, x, z, 1)
      if (r() > smooth(0.2, 0.8, cover) + 0.048) continue
      if (k < 3 || k === 5) {
        if (
          scar > 0.22 ||
          track > 0.17 ||
          w.obstacles.some((o) => dist(o.center, [x, z]) < o.radius + 0.1)
        )
          continue
      } else if (r() < clamp(scar * 1.37 + track * 0.95) * (1 - c.age * 0.004)) continue
      const size =
        k < 2
          ? r(0.56, 1.71) * (0.79 + 0.094 * c.years)
          : k === 2
            ? r(0.57, 1.93)
            : k === 5
              ? r(0.62, 1.71)
              : r(0.77, 1.77) * (1 - 0.56 * track - 0.37 * scar)
      foliage(x, z, k, size)
    }
  }
  for (const p of w.patches)
    if (r() < 0.37 * factor) {
      const [x, z] = local(
        p.center,
        p.angle,
        (r() < 0.5 ? -1 : 1) * p.width * 0.45,
        r(-0.36, 0.36) * p.length
      )
      foliage(x, z, 2, r(0.79, 1.32))
    }
  // Windrows of fine dead crowns and a few larger stems near the coupe edges.
  const crowns = variants(9, (i) => {
    const m = new Model('houppier-sec-' + i, 'wood')
    const c = color(0xffffff)
    function branch(root: V, a: number, len: number, l: number) {
      const end = root.clone().add(dir(a, r(-0.1, 0.27) * len, len))
      const rad = len * (l === 3 ? 0.042 : 0.025)
      m.stick(root, end, rad, rad * 0.46, c, l > 1 ? 5 : 3)
      if (l > 0)
        for (let j = 0; j < 3; j++) {
          branch(
            root.clone().lerp(end, r(0.42, 1)),
            a + r(0.29, 1.16) * (j === 0 ? -1 : 1),
            len * r(0.41, 0.73),
            l - 1
          )
        }
    }
    for (let j = 0; j < 3; j++) branch(new V(), r(-0.82, 0.82), r(0.56, 1.05), 3)
    return [m]
  })
  for (let j = 0; j < area * 0.138 * c.slash; j++) {
    const [x, z] = randP()
    if (ground(g, x, z, 0) > 0.24 || ground(g, x, z, 1) > 0.17) continue
    const k = r(0.48, 1.28)
    pick(crowns)[0].place(
      new V(x, y(x, z) + 0.09, z),
      spin(0.135),
      new V(k, k, k),
      color(r() < 0.53 ? 0xdddad3 : 0x93806e, r(0.5, 1.34))
    )
  }
  for (let j = 0; j < area * 0.065 * factor; j++) {
    const [x, z] = randP()
    if (
      Math.abs(x) < c.size * 0.23 ||
      n(x / 14, z / 14) < 0.12 ||
      ground(g, x, z, 0) + ground(g, x, z, 1) > 0.18
    )
      continue
    foliage(x, z, j % 2, r(0.82, 1.94))
  }
  return all.filter((m) => m.tr.length).map((m) => m.pack())
}
