import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { unzipSync } from 'fflate'
import { run } from './browser.mjs'

const job = JSON.parse(await readFile(process.argv[2] || 'examples/pilot.json', 'utf8'))
const root = resolve(job.output || 'exports', new Date().toISOString().replace(/[:.]/g, '-'))
await mkdir(root, { recursive: true })
console.log(root)
await run(async (page, url) => {
  await page.goto(url)
  await page.waitForFunction(() => window.poquet?.state().ready)
  async function extract(dir, call) {
    const [download] = await Promise.all([page.waitForEvent('download'), call()])
    const path = await download.path()
    const entries = unzipSync(await readFile(path))
    await mkdir(dir, { recursive: true })
    for (const [name, data] of Object.entries(entries)) {
      if (!/^[\w.-]+$/.test(name) || name === '..' || name === '.')
        throw Error('Nom de fichier invalide')
      await writeFile(join(dir, name), data, { flag: 'wx' })
    }
    await download.delete()
  }
  for (const [sceneNo, c] of job.scenes.entries()) {
    const name = 'scene-' + String(sceneNo + 1).padStart(3, '0') + '-' + Number(c.seed)
    const parent = join(root, name)
    const poses = job.posesFile ? JSON.parse(await readFile(job.posesFile, 'utf8')) : null
    if (poses && !poses.poses && !poses.shots) throw Error('Fichier de poses non reconnu')
    if (sceneNo || Object.keys(c).length !== 1 || c.seed !== 734 || job.flight || poses)
      await page.evaluate(
        ([c, f, list]) => window.poquet.regenerate(c, f, list),
        [c, job.flight || {}, poses?.shots ? poses : poses?.poses]
      )
    const state = await page.evaluate(() => window.poquet.state())
    console.log(name, state.count, 'poquets,', state.poses.length, 'vues')
    await mkdir(parent, { recursive: true })
    await writeFile(join(parent, 'job.json'), JSON.stringify({ ...job, scenes: [c] }, null, 2))
    if (job.mesh !== false)
      await extract(join(parent, 'world'), () =>
        page.evaluate(
          ([pitch, n]) => window.poquet.saveScene(pitch, n),
          [job.pitch ?? 0.05, job.textureSize ?? 4096]
        )
      )
    else
      await writeFile(
        join(parent, 'scene.json'),
        JSON.stringify(await page.evaluate(() => window.poquet.registry()))
      )
    for (let i = 0; i < state.poses.length; i++) {
      const folder = join(parent, 'acquisitions', 'vue-' + String(i + 1).padStart(4, '0'))
      await extract(folder, () => page.evaluate((i) => window.poquet.save(i), i))
      console.log(folder)
    }
  }
})
