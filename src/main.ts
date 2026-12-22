import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { initial, type Config } from './world/config'
import { ground } from './world/surface'
import {
  flight,
  flightDefaults,
  fitFlight,
  footprint,
  importODM,
  nadir,
  perspective,
  scaleK,
  type Pose,
  type Flight,
  type WebODM,
} from './camera'
import { textures } from './render/maps'
import { prepare, assemble, type Stage } from './render/scene'
import { capture } from './render/capture'
import { json, download, zip, registry } from './export/files'
import { saveFrame, saveFlight, sceneFiles } from './export/package'
import { toolbar, dialog, el, input, select, on, text, num, fmt, error } from './controls'

toolbar()
const stage = el('stage'),
  r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
r.getContext().disable(r.getContext().DITHER)
stage.append(r.domElement)
const maps = textures()
let scene: Stage,
  config = initial,
  plan = flightDefaults,
  poses: Pose[] = [],
  index = 0
let camera: T.PerspectiveCamera,
  controls: OrbitControls,
  view = 'nadir',
  ready = false,
  generation = 0,
  busy = false,
  dirty = false,
  moving = false,
  settleTimer: ReturnType<typeof setTimeout> | undefined,
  lastRenderSize = ''
const current = () => poses[index]
const buttons = document.querySelectorAll<HTMLButtonElement>('button[data-view]')
const quality = () => select('quality').value
const balancedMode = () => quality() === 'balanced'
const show = (msg: string) => {
  el('loading').hidden = false
  el('loading').querySelector('span')!.textContent = msg
}
async function task(msg: string, fn: () => Promise<void>) {
  if (busy) return
  busy = true
  ready = false
  show(msg)
  el('error').hidden = true
  text('state', 'Calcul en cours')
  el('state').classList.remove('ready')
  document.querySelectorAll<HTMLElement>('header,aside').forEach((e) => (e.inert = true))
  try {
    await new Promise((resolve) => setTimeout(resolve, 30))
    await fn()
  } catch (e) {
    error(e)
    console.warn(String(e))
    throw e
  } finally {
    busy = false
    ready = !!scene
    el('loading').hidden = true
    document.querySelectorAll<HTMLElement>('header,aside').forEach((e) => (e.inert = false))
    text('state', ready ? 'Scène prête' : 'Échec')
    el('state').classList.toggle('ready', ready)
  }
}
function start(msg: string, fn: () => Promise<void>) {
  void task(msg, fn).catch(() => {})
}
function draw() {
  if (!scene || !camera) return
  setRenderSize()
  // Change only the depth terms so the calibrated principal point stays intact.
  const distance = camera.position.length()
  const far = Math.max(500, distance + 400)
  const near = Math.max(0.5, distance - 400)
  if (camera.far !== far || camera.near !== near) {
    camera.far = far
    camera.near = near
    const projection = camera.projectionMatrix
    projection.elements[10] = -(far + near) / (far - near)
    projection.elements[14] = (-2 * far * near) / (far - near)
    camera.projectionMatrixInverse.copy(projection).invert()
  }
  scene.draw(camera, balancedMode(), moving)
  const p = camera.position,
    agl = p.y - ground(scene.grid, p.x, p.z)
  text('coordinates', 'X ' + fmt(p.x) + ' m    Z ' + fmt(p.z) + ' m    AGL ' + fmt(agl) + ' m')
  const north = new T.Vector3(0, 0, -1).applyQuaternion(camera.quaternion.clone().invert())
  el('compass').style.transform = 'rotate(' + Math.atan2(north.x, north.y) + 'rad)'
  const scale = el('scale')
  scale.hidden = camera.getWorldDirection(new T.Vector3()).y > -0.99 || agl <= 0
  if (!scale.hidden) {
    const px = (camera.projectionMatrix.elements[0] * r.domElement.clientWidth) / (agl * 2)
    const unit = 10 ** Math.floor(Math.log10(130 / px))
    const m = unit * ([1, 2, 5].findLast((i) => i * unit * px <= 130) ?? 1)
    scale.querySelector('span')!.textContent = fmt(m) + ' m'
    scale.querySelector('div')!.style.width = m * px + 'px'
  }
  dirty = false
}
function redraw() {
  if (dirty) return
  dirty = true
  requestAnimationFrame(() => {
    if (dirty) draw()
  })
}
function stopNavigation() {
  clearTimeout(settleTimer)
  moving = false
}
function navigate() {
  if (balancedMode()) {
    moving = true
    clearTimeout(settleTimer)
    settleTimer = setTimeout(() => {
      moving = false
      redraw()
    }, 230)
  }
  redraw()
}
function setRenderSize() {
  const { width: w, height: h } = current().k
  const W = stage.clientWidth
  const H = stage.clientHeight
  const ratio = Math.max(W / w, H / h)
  const x = Math.max(1, Math.round(w * ratio))
  const y = Math.max(1, Math.round(h * ratio))
  const maxSide = balancedMode() ? (moving ? 600 : 1500) : r.capabilities.maxTextureSize
  const scale = Math.min(balancedMode() ? 0.75 : 1, maxSide / Math.max(x, y))
  const a = Math.max(1, Math.round(x * scale))
  const b = Math.max(1, Math.round(y * scale))
  const signature = [generation, W, H, x, y, a, b].join(':')
  if (signature === lastRenderSize) return
  lastRenderSize = signature
  if (r.domElement.width !== a || r.domElement.height !== b) r.setSize(a, b, false)
  Object.assign(r.domElement.style, {
    position: 'absolute',
    width: x + 'px',
    height: y + 'px',
    left: (W - x) / 2 + 'px',
    top: (H - y) / 2 + 'px',
  })
  scene.debug.scene.traverse((o) => {
    if (o instanceof T.Mesh && o.material.isLineMaterial)
      o.material.linewidth = ((o.parent === scene.debug.roads ? 1.55 : 2.5) * a) / x
  })
  text('resolution', fmt(a) + ' × ' + fmt(b) + ' px')
}
function resize() {
  draw()
}
function choose(name: string) {
  stopNavigation()
  view = name
  controls?.dispose()
  let pose = current(),
    target: T.Vector3
  if (name === 'close') pose = nadir(scene.grid, -8, 0, 14, pose.k, 'close')
  camera = perspective(pose)
  const desired = camera.quaternion.clone(),
    eye = camera.position.clone()
  const g = scene.grid
  target = camera
    .getWorldDirection(new T.Vector3())
    .multiplyScalar(eye.y - ground(g, eye.x, eye.z))
    .add(eye)
  const overview = name === 'oblique' && input('route').checked
  if (overview) {
    const bounds = new T.Box3()
    for (const pose of poses) {
      const [x, y, z] = pose.center
      bounds.expandByPoint(new T.Vector3(x, y, z))
      bounds.expandByPoint(new T.Vector3(x, ground(g, x, z), z))
    }
    bounds.getCenter(target)
    const radius = bounds.getBoundingSphere(new T.Sphere()).radius + 1
    const distance = Math.max(12, radius * 2.65)
    camera.position.copy(target).addScaledVector(new T.Vector3(1, 0.65, 0.45).normalize(), distance)
    camera.lookAt(target)
  } else if (name === 'oblique' || name === 'ground') {
    const low = name === 'ground'
    const flatness = ([x, z]: [number, number]) =>
      Math.abs(ground(g, x + 1, z) - ground(g, x - 1, z)) +
      Math.abs(ground(g, x, z + 1) - ground(g, x, z - 1))
    const start = scene.world.patches
      .filter((p) => !p.side)
      .sort((a, b) => flatness(a.center) - flatness(b.center))[0].center
    const x = low ? start[0] : 9,
      z = low ? start[1] : 20
    camera.position.set(x, ground(g, x, z) + (low ? 1.67 : 13), z)
    target.set(low ? x : 0, ground(g, low ? x : 0, low ? z - 6 : 0) + (low ? 0.4 : 0), low ? z - 6 : 0)
    camera.lookAt(target)
  }
  controls = new OrbitControls(camera, r.domElement)
  controls.target.copy(target)
  controls.enableDamping = false
  controls.minDistance = 0.65
  controls.maxPolarAngle = Math.PI * 0.59
  controls.zoomToCursor = true
  controls.update()
  if (name === 'nadir' || name === 'close') {
    camera.position.copy(eye)
    camera.quaternion.copy(desired)
  }
  controls.addEventListener('change', navigate)
  controls.addEventListener('start', () => {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === 'oblique')))
    view = 'free'
  })
  buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === name)))
  resize()
}
function layers() {
  const d = scene.debug,
    show = el('annotations').getAttribute('aria-pressed') === 'true'
  d.boxes.visible = show && select('format').selectedIndex === 0
  d.polygons.visible = show && !d.boxes.visible
  d.roads.visible = input('roads').checked
  d.flight.visible = input('route').checked
  el('formatRow').hidden = !show
  el('annotations').querySelector('span')!.textContent = show
    ? 'Masquer les annotations'
    : 'Afficher les annotations'
}
function setFlight(next: Flight, list?: Pose[]) {
  const nextPoses = list ?? flight(scene.grid, next).poses
  if (!nextPoses.length) throw Error('Vol vide')
  for (const p of nextPoses) {
    if (
      ![p.k.fx, p.k.fy, p.k.width, p.k.height].every((v) => v > 0 && Number.isFinite(v)) ||
      ![...p.center, ...p.quaternion, p.k.cx, p.k.cy].every(Number.isFinite)
    )
      throw Error('Pose invalide')
    if (
      p.center[1] <= ground(scene.grid, p.center[0], p.center[2]) ||
      Math.abs(Math.hypot(...p.quaternion) - 1) > 1e-4 ||
      ![p.k.width, p.k.height].every(Number.isInteger)
    )
      throw Error('Pose ou dimensions invalides')
    footprint(scene.grid, p)
  }
  scene.flightPlan = list ? null : next
  plan = next
  poses = nextPoses
  index = Math.floor(poses.length / 2)
  const pose = select('pose')
  pose.replaceChildren(
    ...poses.map(
      (_, i) =>
        new Option(
          String(i + 1).padStart(2, '0') + ' / ' + String(poses.length).padStart(2, '0'),
          String(i)
        )
    )
  )
  pose.selectedIndex = index
  text(
    'overlapText',
    list ? 'Importé' : fmt(100 * plan.along) + ' % / ' + fmt(100 * plan.across) + ' %'
  )
  pick()
}
function pick() {
  index = select('pose').selectedIndex
  const {
    center: [x, y, z],
    k,
  } = current()
  text('nativeText', fmt(k.width) + ' × ' + fmt(k.height))
  const [startX, , startZ] = poses[0].center
  text('altitudeText', fmt(y - ground(scene.grid, startX, startZ)) + ' m')
  text('aglText', fmt(y - ground(scene.grid, x, z)) + ' m')
  scene.debug.setRoute(
    poses.map((p) => p.center),
    index,
    footprint(scene.grid, current())
  )
  lastRenderSize = ''
  choose(input('route').checked ? 'oblique' : 'nadir')
}
async function build(c: Config, f: Flight = plan, external?: Pose[], fit = false) {
  const [data, tex] = await Promise.all([prepare(c, fit), maps])
  if (fit) f = fitFlight(data.grid, f, plan)
  c = { ...data.world.config, years: c.years }
  const next = assemble(r, data, tex)
  lastRenderSize = ''
  const old = scene
  scene = next
  try {
    setFlight(f, external)
  } catch (e) {
    scene = old
    next.dispose()
    throw e
  }
  old?.dispose()
  config = c
  generation++
  for (const k of ['seed', 'count', 'size', 'season'] as const) {
    if (k === 'size' && ![...select(k).options].some((o) => o.value === String(c.size)))
      select(k).add(new Option(c.size + ' × ' + c.size + ' m', String(c.size)))
    input(k).value = String(c[k])
  }
  text('total', String(scene.world.patches.length))
  text('stats', c.size + ' × ' + c.size + ' m    ·    ' + c.stumps + ' souches')
  layers()
  draw()
  // Force shader compilation, both bakes and first draw to complete before diagnostics.
  r.getContext().finish()
}
function edits(): Config {
  return {
    ...config,
    seed: num('seed'),
    count: num('count'),
    size: Number(select('size').value),
    season: select('season').value,
  }
}
function regen(c: Config) {
  start('Génération du terrain…', () => build(c, plan, undefined, true))
}
on('regenerate', () => regen(edits()))
on('openConfig', () => dialog(true, edits(), plan, (v) => regen({ ...edits(), ...v } as Config)))
on('openFlight', () =>
  dialog(false, config, plan, (values, file) =>
    start('Préparation du vol…', async () => {
      const { width, height, fx, fy, cx, cy, ...f } = values
      const input = file ? JSON.parse(await file.text()) : null
      const list = input ? (input.shots ? importODM(input) : input.poses) : undefined
      if (input && !list) throw Error('Fichier de poses non reconnu')
      const requested = { ...f, k: { width, height, fx, fy, cx, cy } } as Flight
      setFlight(list ? requested : fitFlight(scene.grid, requested, plan), list)
    })
  )
)
buttons.forEach((b) => (b.onclick = () => choose(b.dataset.view!)))
on('annotations', () => {
  const button = el('annotations')
  button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'))
  layers()
  draw()
})
for (const id of ['format', 'roads'])
  el(id).onchange = () => {
    layers()
    draw()
  }
input('route').onchange = () => {
  layers()
  if (input('route').checked) choose('oblique')
  else draw()
}
select('pose').onchange = pick
select('quality').onchange = () => {
  stopNavigation()
  resize()
}
on('reset', () => choose('nadir'))
for (const [key, delta] of [
  ['zoomin', -300],
  ['zoomout', 300],
] as const)
  on(key, () =>
    r.domElement.dispatchEvent(
      new WheelEvent('wheel', {
        deltaY: delta,
        clientX: stage.getBoundingClientRect().x + stage.clientWidth / 2,
        clientY: stage.getBoundingClientRect().y + stage.clientHeight / 2,
      })
    )
  )
on('scene', () =>
  start('Export du maillage et des rasters…', async () =>
    download(zip(await sceneFiles(scene, poses)), 'scene-' + config.seed + '.zip')
  )
)
on('single', () => start('Export de l’acquisition…', () => saveFrame(scene, current(), poses, index)))
on('registry', () => download(json(registry(scene, poses)), 'registre-' + config.seed + '.json'))
on('launch', () => start('Préparation du vol…', () => saveFlight(scene, poses, show)))
new ResizeObserver(() => {
  if (ready) resize()
}).observe(stage)
window.addEventListener('keydown', (e) => {
  if (!ready || e.target instanceof HTMLInputElement || document.querySelector('dialog[open]')) return
  const k = e.key.toLowerCase()
  if (k === '1' || k === '2') {
    choose(k === '1' ? 'nadir' : 'close')
    return
  }
  const v = new T.Vector3(
    Number(k === 'd') - Number('aq'.includes(k)),
    0,
    Number(k === 's') - Number('wz'.includes(k))
  )
  v.applyQuaternion(camera.quaternion)
  if (k === 'r' || k === 'f') v.y = k === 'r' ? 1 : -1
  if (!v.lengthSq()) return
  if (Math.abs(camera.getWorldDirection(new T.Vector3()).y) < 0.94 && k !== 'r' && k !== 'f') v.y = 0
  v.normalize().multiplyScalar(e.shiftKey ? 2 : 0.45)
  camera.position.add(v)
  controls.target.add(v)
  view = 'free'
  navigate()
})
const api = {
  state: () => ({
    ready,
    generation,
    busy,
    seed: config.seed,
    count: scene?.world.patches.length,
    ids: scene?.world.patches.map((p) => p.id),
    annotations: el('annotations').getAttribute('aria-pressed') === 'true',
    view,
    pose: current(),
    camera: camera && {
      center: camera.position.toArray(),
      quaternion: camera.quaternion.toArray(),
      projection: camera.projectionMatrix.toArray(),
    },
    resolution: [r.domElement.width, r.domElement.height],
    quality: quality(),
    moving,
    displayTriangles: scene?.displayTriangles(),
    instanceCounts: scene?.instanceCounts(),
    poses,
  }),
  choose,
  pick: (i: number) => {
    select('pose').selectedIndex = i
    pick()
  },
  regenerate: (c: Partial<Config>, f: Partial<Flight> = {}, list?: Pose[] | WebODM) =>
    task('Génération du terrain…', () =>
      build(
        { ...initial, ...c },
        { ...flightDefaults, ...f, k: { ...flightDefaults.k, ...f.k } },
        list && !Array.isArray(list) ? importODM(list) : list
      )
    ),
  registry: () => registry(scene, poses),
  saveScene: (pitch = 0.05, n = 4096) =>
    task('Export 3D…', async () =>
      download(zip(await sceneFiles(scene, poses, pitch, n)), 'scene.zip')
    ),
  save: (i: number) => task('Export…', () => saveFrame(scene, poses[i], poses, i)),
  sample: (w = 800, i = index) => capture(scene, { ...poses[i], k: scaleK(poses[i].k, w) }),
  height: (x: number, z: number) => ground(scene.grid, x, z),
}
Object.assign(window, { poquet: api })
start('Génération du terrain…', () => build(initial))
