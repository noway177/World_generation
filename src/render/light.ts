import {
  Vector3,
  Scene,
  WebGLCubeRenderTarget,
  CubeCamera,
  WebGLRenderer,
  LinearMipmapLinearFilter,
} from 'three'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { seasons, type Config } from '../world/config'
import { rad } from '../world/math'
export function lighting(c: Config) {
  const day = seasons[c.season],
    lat = c.latitude * rad
  const dec = 23.44 * rad * Math.sin(((day - 81) * 2 * Math.PI) / 365)
  const b = (2 * Math.PI * (day - 81)) / 364,
    eq = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)
  const ha = rad * (15 * (c.hour - c.utcOffset + eq / 60 - 12) + c.longitude)
  const v = new Vector3(
    -Math.cos(dec) * Math.sin(ha),
    Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha),
    Math.sin(lat) * Math.cos(dec) * Math.cos(ha) - Math.cos(lat) * Math.sin(dec)
  )
  const azimuth = c.azimuth ?? (Math.atan2(v.x, -v.z) / rad + 360) % 360,
    elevation = c.elevation ?? Math.max(5, Math.asin(v.y) / rad)
  if (elevation < 5 || elevation > 90) throw Error('Soleil sous l’horizon ou trop bas')
  const sun = new Vector3(
    Math.sin(azimuth * rad) * Math.cos(elevation * rad),
    Math.sin(elevation * rad),
    -Math.cos(azimuth * rad) * Math.cos(elevation * rad)
  )
  return { azimuth, elevation, sun }
}

export function atmosphere(r: WebGLRenderer, sun: Vector3) {
  const env = new Scene(),
    dome = new Sky()
  dome.scale.setScalar(1000)
  const u = dome.material.uniforms
  u.sunPosition.value.copy(sun).multiplyScalar(400000)
  u.rayleigh.value = 1.82
  u.turbidity.value = 4.8
  u.mieCoefficient.value = 0.005
  env.add(dome)
  const map = new WebGLCubeRenderTarget(256, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
  })
  const camera = new CubeCamera(0.1, 1500, map)
  camera.update(r, env)
  dome.material.dispose()
  dome.geometry.dispose()
  return map
}
