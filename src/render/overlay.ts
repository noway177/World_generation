import * as T from 'three'
import type { World } from '../world/layout'
import { ground, type Grid } from '../world/surface'
import { dist, type Poly } from '../world/math'
import { Line2 } from 'three/examples/jsm/lines/Line2.js'
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
export function overlay(w: World, g: Grid) {
  const scene = new T.Scene(),
    boxes = new T.Group(),
    polygons = new T.Group(),
    roads = new T.Group(),
    flight = new T.Group()
  scene.add(roads, flight, boxes, polygons)
  boxes.visible = polygons.visible = roads.visible = flight.visible = false
  function draw(group: T.Group, poly: Poly, color: number, loop = true) {
    const p: number[] = []
    for (let j = 0; j < poly.length - (loop ? 0 : 1); j++) {
      let a = poly[j],
        b = poly[(j + 1) % poly.length],
        n = Math.ceil(dist(a, b) / 0.12)
      if (!n) continue
      for (let i = p.length ? 1 : 0; i <= n; i++) {
        let x = a[0] + ((b[0] - a[0]) * i) / n,
          z = a[1] + ((b[1] - a[1]) * i) / n
        p.push(x, ground(g, x, z) + 0.012, z)
      }
    }
    drawLine(group, p, color)
  }
  function drawLine(group: T.Group, p: number[], color: number, depthTest = false) {
    if (p.length < 6) return
    const geo = new LineGeometry().setPositions(p)
    group.add(
      new Line2(
        geo,
        new LineMaterial({
          color,
          linewidth: group === roads ? 1.5 : 2.4,
          depthTest,
          depthWrite: false,
          toneMapped: false,
        })
      )
    )
  }
  for (const p of w.patches) {
    draw(boxes, p.box, 0xff2021)
    draw(polygons, p.polygon, 0xff2021)
  }
  for (const road of w.roads) for (const t of road.tracks) draw(roads, t, 0xfcc649, false)
  function setRoute(centers: T.Vector3Tuple[], selected: number, field: Poly) {
    for (const child of [...flight.children] as T.Mesh<T.BufferGeometry, T.Material>[]) {
      child.geometry.dispose()
      child.material.dispose()
      flight.remove(child)
    }
    draw(flight, field, 0x6ff7ff)
    drawLine(flight, centers.flat(), 0x007798, true)
    for (const [i, center] of centers.entries()) {
      const active = i === selected
      const marker = new T.Mesh(
        new T.SphereGeometry(active ? 0.65 : 0.4, 16, 12),
        new T.MeshBasicMaterial({ color: active ? 0xff6226 : 0x007798, toneMapped: false })
      )
      marker.position.fromArray(center)
      flight.add(marker)
    }
  }
  return { scene, boxes, polygons, roads, flight, setRoute }
}
