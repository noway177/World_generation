import { run } from './browser.mjs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
const world = process.argv[2] || 'exports/pilote/scene-001-734/world'
const manifest = JSON.parse(await readFile(world + '/scene.json', 'utf8'))
await run(async (p, url) => {
  await p.goto(url)
  await p.waitForFunction(() => window.poquet?.state().ready)
  await p.evaluate(() => {
    const input = document.createElement('input')
    input.type = 'file'
    input.id = 'glbfile'
    input.hidden = true
    document.body.append(input)
  })
  await p.setInputFiles('#glbfile', world + '/scene.glb')
  const decoded = await p.evaluate(async () => {
    const { GLTFLoader } = await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js')
    const data = await document.querySelector('#glbfile').files[0].arrayBuffer()
    const model = await new GLTFLoader().parseAsync(data, '')
    let instances = 0,
      triangles = 0
    model.scene.traverse((obj) => {
      if (!obj.isMesh) return
      if (obj.isInstancedMesh) instances += obj.count
      triangles += (obj.geometry.index.count / 3) * (obj.count || 1)
    })
    return { instances, triangles }
  })
  assert.equal(
    decoded.instances,
    manifest.assets.reduce((s, b) => s + b.instances, 0)
  )
  assert.equal(
    decoded.triangles,
    manifest.assets.reduce((s, b) => s + b.triangles * b.instances, manifest.terrain.triangles)
  )
  console.log('GLB rouvert', decoded)
  await p.click('#openFlight')
  for (const [k, v] of Object.entries({
    width: 800,
    height: 600,
    fx: 550,
    fy: 550,
    cx: 399.5,
    cy: 299.5,
    shots: 2,
    lines: 2,
  }))
    await p.fill('[name=' + k + ']', String(v))
  await p.click('#form button[type=submit]')
  await p.waitForFunction(() => window.poquet.state().ready && window.poquet.state().poses.length === 4)
  const [download] = await Promise.all([p.waitForEvent('download'), p.click('#launch')])
  const files = unzipSync(await readFile(await download.path()))
  assert.equal(Object.keys(files).length, 33)
  for (let j = 1; j <= 4; j++) {
    const path = 'vue-000' + j + '/'
    assert.equal(files[path + 'depth_m.npy'].length, 800 * 600 * 4 + 128)
    assert.equal(files[path + 'visible.npy'].length, 800 * 600 + 128)
  }
  await download.delete()
  console.log('Bouton de vol · quatre vues relues')
  await p.click('#openFlight')
  await p.setInputFiles('#file', world + '/scene.json')
  await p.click('#form button[type=submit]')
  await p.waitForFunction(() => window.poquet.state().ready && window.poquet.state().poses.length === 3)
  const result = await p.evaluate(() => window.poquet.state())
  assert.deepEqual(result.camera.center, manifest.poses[1].center)
  assert.deepEqual(result.pose.k, manifest.poses[1].k)
  console.log('Import des poses · centre et intrinsics identiques')
})
