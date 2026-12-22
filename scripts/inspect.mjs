import { run } from './browser.mjs'
import { strict as assert } from 'node:assert'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'

const dir = 'local/review'
await mkdir(dir, { recursive: true })
const hashes = (bytes) => createHash('sha256').update(bytes).digest('hex')
await run(async (p, url) => {
  const state = () => p.evaluate(() => window.poquet.state())
  const choose = (name) => p.evaluate((name) => window.poquet.choose(name), name)
  const shot = (name) => p.screenshot({ path: dir + '/' + name + '.png' })
  await p.goto(url)
  await p.waitForFunction(() => window.poquet?.state().ready)
  const initial = await state()
  assert.equal(initial.count, 30)
  assert.equal(initial.annotations, false)
  assert.equal(initial.poses.length, 3)
  const camera = initial.camera
  assert.equal(initial.pose.center[2], 0)
  assert.deepEqual(camera.center, initial.pose.center)
  const registry = await p.evaluate(() => window.poquet.registry())
  await shot('ui')
  async function snapshot() {
    const [d] = await Promise.all([p.waitForEvent('download'), p.evaluate(() => window.poquet.save(1))])
    const files = unzipSync(await readFile(await d.path()))
    const out = {}
    for (const [name, data] of Object.entries(files)) out[name] = hashes(data)
    assert.deepEqual(Object.keys(out).sort(), [
      'amodal.npy',
      'amodal.png',
      'amodal_rows.json',
      'camera.json',
      'depth_m.npy',
      'rgb.png',
      'scene.json',
      'visible.npy',
      'visible.png',
    ])
    await d.delete()
    return out
  }
  const before = await snapshot()
  await p.getByRole('button', { name: 'Afficher les annotations' }).click()
  assert((await state()).annotations)
  await shot('ui-box')
  const boxes = await snapshot()
  assert.deepEqual(before, boxes, 'Export différent avec les rectangles rouges')
  await p.selectOption('#format', { index: 1 })
  await p.check('#roads')
  await p.check('#route')
  assert.notDeepEqual((await state()).camera.center, camera.center)
  await shot('ui-flight')
  await choose('nadir')
  await shot('ui-polygons')
  assert.deepEqual((await state()).camera, camera)
  assert.deepEqual(await p.locator('#quality option').allTextContents(), ['Équilibré', 'Détaillé'])
  assert(initial.instanceCounts.complete > 0)
  assert.equal(initial.instanceCounts.preview, initial.instanceCounts.complete)
  await p.selectOption('#quality', 'full')
  const detailed = await state()
  assert(detailed.resolution[0] > initial.resolution[0])
  assert(detailed.displayTriangles > initial.displayTriangles)
  const after = await snapshot()
  assert.deepEqual(before, after, 'Export différent après activation des calques')
  console.log('Export natif 5280 × 3956 identique avec et sans calques')
  await p.getByRole('button', { name: 'Masquer les annotations' }).click()
  await p.uncheck('#route')
  await p.uncheck('#roads')
  assert.equal((await state()).generation, initial.generation)
  assert.deepEqual((await state()).camera, camera)
  for (const v of ['oblique', 'ground', 'close', 'nadir']) {
    await choose(v)
    await shot('ui-' + v)
  }
  await p.selectOption('#quality', 'balanced')
  await choose('oblique')
  const settled = await state()
  const moving = await p.evaluate(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd' }))
    await new Promise((done) => requestAnimationFrame(done))
    return window.poquet.state()
  })
  assert(moving.moving)
  assert(moving.displayTriangles < settled.displayTriangles * 0.15)
  await p.waitForFunction((triangles) => {
    const view = window.poquet.state()
    return !view.moving && view.displayTriangles > triangles
  }, moving.displayTriangles)
  await choose('nadir')
  await p.selectOption('#pose', '2')
  assert.notDeepEqual((await state()).camera.center, camera.center)
  assert.deepEqual(await p.evaluate(() => window.poquet.registry()), registry)
  // Cross-check the central pixel convention with independent ray back-projection.
  const samples = await p.evaluate(() => {
    const api = window.poquet,
      poses = api.state().poses
    const out = []
    for (let i = 0; i < poses.length; i++) {
      const { k, center } = poses[i],
        w = 896,
        h = Math.round((k.height * w) / k.width),
        sx = w / k.width,
        sy = h / k.height
      const f = api.sample(w, i)
      let visible = 0,
        hidden = 0,
        delta = 0,
        missing = 0,
        overlaid = 0
      const ids = new Set()
      for (let j = 0; j < w * h; j++) {
        const id = f.visible[j]
        if (f.rgba[j * 4] === 255 && f.rgba[j * 4 + 1] === 32 && f.rgba[j * 4 + 2] === 33) overlaid++
        if (!id && f.amodal[j]) hidden++
        if (!id) continue
        ids.add(id)
        visible++
        if (id !== f.amodal[j]) missing++
        const d = f.depth[j]
        const x = center[0] + ((((j % w) + 0.5) / sx - k.cx - 0.5) / k.fx) * d
        const z = center[2] + (((Math.floor(j / w) + 0.5) / sy - k.cy - 0.5) / k.fy) * d
        delta = Math.max(delta, Math.abs(center[1] - d - api.height(x, z)))
      }
      out.push({ visible, hidden, maxHeightError: delta, missing, ids: ids.size, overlaid })
    }
    return out
  })
  console.log('Contrôles par vue', samples)
  for (const a of samples) {
    assert(a.hidden > 100 && a.visible > 1000 && a.ids > 10)
    assert.equal(a.missing, 0)
    assert.equal(a.overlaid, 0)
    assert(a.maxHeightError < 0.005)
  }
  for (const [seed, count] of [
    [3, 30],
    [821, 23],
  ]) {
    await p.evaluate(async (c) => window.poquet.regenerate(c), { seed, count })
    assert.equal((await state()).count, count)
    await shot('seed-' + seed)
    await p.click('#annotations')
    await shot('seed-' + seed + '-polygons')
    await p.click('#annotations')
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await shot('mobile')
  await writeFile(
    dir + '/inspection.json',
    JSON.stringify({ initial, hashes: before, samples }, null, 2)
  )
})
