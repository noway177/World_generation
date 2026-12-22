export type P = [number, number]
export type Poly = P[]
export const rad = Math.PI / 180
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export function smooth(a: number, b: number, x: number) {
  let t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export function random(seed: number) {
  let s = seed | 0
  return (a = 0, b = 1) => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return a + ((b - a) * ((t ^ (t >>> 14)) >>> 0)) / 4294967296
  }
}
export const local = (c: P, a: number, u: number, v: number): P => [
  c[0] + u * Math.cos(a) + v * Math.sin(a),
  c[1] - u * Math.sin(a) + v * Math.cos(a),
]
export const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1])
export function d2(x: number, z: number, a: P, b: P) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))
  return (x - a[0] - t * dx) ** 2 + (z - a[1] - t * dz) ** 2
}
export function signedDistance(x: number, z: number, poly: Poly) {
  let inside = false,
    d = Infinity
  for (let j = poly.length - 1, i = 0; i < poly.length; j = i++) {
    const a = poly[i],
      b = poly[j]
    if (a[1] > z != b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0])
      inside = !inside
    d = Math.min(d, d2(x, z, a, b))
  }
  return Math.sqrt(d) * (inside ? -1 : 1)
}
const cross = (a: P, b: P, c: P) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
export function bounds(p: Poly) {
  let x = Infinity,
    z = Infinity,
    X = -Infinity,
    Z = -Infinity
  for (const [i, j] of p) {
    x = Math.min(x, i)
    z = Math.min(z, j)
    X = Math.max(X, i)
    Z = Math.max(Z, j)
  }
  return { x, z, X, Z }
}
// Inclusive segment intersection, containment and edge clearance for concave rings.
export function conflict(p: Poly, q: Poly, gap = 0) {
  const A = bounds(p),
    B = bounds(q)
  if (A.x > B.X + gap || B.x > A.X + gap || A.z > B.Z + gap || B.z > A.Z + gap) return false
  if (signedDistance(...p[0], q) <= gap || signedDistance(...q[0], p) <= gap) return true
  for (let i = 0; i < p.length; i++) {
    const a = p[i],
      b = p[(i + 1) % p.length]
    for (let j = 0; j < q.length; j++) {
      const c = q[j],
        d = q[(j + 1) % q.length]
      if (
        Math.min(a[0], b[0]) > Math.max(c[0], d[0]) + gap ||
        Math.min(c[0], d[0]) > Math.max(a[0], b[0]) + gap ||
        Math.min(a[1], b[1]) > Math.max(c[1], d[1]) + gap ||
        Math.min(c[1], d[1]) > Math.max(a[1], b[1]) + gap
      )
        continue
      if (cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0) return true
      if (Math.min(d2(...c, a, b), d2(...d, a, b), d2(...a, c, d), d2(...b, c, d)) <= gap * gap)
        return true
    }
  }
  return false
}

export function simple(poly: Poly) {
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length]
    if (dist(a, b) < 1e-6) return false
    for (let j = i + 2; j < poly.length; j++) {
      if (i === 0 && j === poly.length - 1) continue
      const c = poly[j],
        d = poly[(j + 1) % poly.length]
      if (
        Math.max(a[0], b[0]) < Math.min(c[0], d[0]) ||
        Math.max(c[0], d[0]) < Math.min(a[0], b[0]) ||
        Math.max(a[1], b[1]) < Math.min(c[1], d[1]) ||
        Math.max(c[1], d[1]) < Math.min(a[1], b[1])
      )
        continue
      if (cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0) return false
    }
  }
  return true
}
