import type { Stage } from '../render/scene'
import type { Pose } from '../camera'
import { frameFiles, json, rasterFiles, registry, zip, download, type Files } from './files'
import { capture } from '../render/capture'
import { mesh, points } from './mesh'
import { calibration } from '../camera'
export async function sceneFiles(s: Stage, poses: Pose[], pitch = 0.05, textureSize = 4096) {
  const files: Files = {
    'scene.json': json(registry(s, poses)),
    'calibration-source.json': json(calibration),
    ...(await rasterFiles(s, pitch)),
    'surfaces.ply': points(s),
  }
  files['scene.glb'] = await mesh(s, textureSize)
  return files
}
export async function saveFrame(s: Stage, p: Pose, poses: Pose[], index: number) {
  const files = await frameFiles(s, p, capture(s, p))
  files['scene.json'] = json(registry(s, poses))
  download(
    zip(files),
    'scene-' + s.world.config.seed + '-vue-' + String(index + 1).padStart(4, '0') + '.zip'
  )
}
export async function saveFlight(s: Stage, poses: Pose[], progress: (message: string) => void) {
  const files: Files = { 'scene.json': json(registry(s, poses)) }
  for (const [i, p] of poses.entries()) {
    progress('Acquisition ' + (i + 1) + ' / ' + poses.length)
    await new Promise((resolve) => setTimeout(resolve, 50))
    // Release each view separately on long flights. CLI always streams by view.
    if (poses.length > 5) {
      await saveFrame(s, p, poses, i)
      continue
    }
    const f = await frameFiles(s, p, capture(s, p))
    for (const [k, a] of Object.entries(f)) files['vue-' + String(i + 1).padStart(4, '0') + '/' + k] = a
  }
  if (poses.length <= 5) download(zip(files), 'vol-' + s.world.config.seed + '.zip')
}
