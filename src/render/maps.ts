import * as T from 'three'
export const names = [
  'burned_ground_01',
  'brown_mud_rocks_01',
  'forest_ground_04',
  'leafy_grass',
  'bark_brown_02',
  'rock_ground_02',
]
const asset = (id: string, suffix: string) => '/maps/' + id + '_' + suffix + '.jpg'
export const maps = names.flatMap((n) =>
  ['Diffuse', 'nor_gl', 'arm', 'Displacement'].map((s) => asset(n, s))
)
// RGBA array layers keep all PBR inputs under the WebGL2 sampler limit.
export async function textures() {
  const n = 2048,
    size = n * n * 4,
    albedo = new Uint8Array(size * names.length),
    detail = new Uint8Array(albedo.length)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  async function read(name: string, suffix: string) {
    const img = new Image()
    img.src = asset(name, suffix)
    await img.decode()
    ctx.drawImage(img, 0, 0, n, n)
    return ctx.getImageData(0, 0, n, n).data
  }
  for (const [i, name] of names.entries()) {
    const start = i * size
    albedo.set(await read(name, 'Diffuse'), start)
    detail.set(await read(name, 'nor_gl'), start)
    const orm = await read(name, 'arm'),
      h = await read(name, 'Displacement')
    for (let j = 0; j < size; j += 4) {
      albedo[start + j + 3] = h[j]
      detail[start + j + 2] = orm[j + 1]
      detail[start + j + 3] = orm[j]
    }
  }
  function array(a: Uint8Array<ArrayBuffer>) {
    const t = new T.DataArrayTexture(a, n, n, names.length)
    t.minFilter = T.LinearMipmapLinearFilter
    t.magFilter = T.LinearFilter
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.generateMipmaps = true
    t.anisotropy = 4
    t.needsUpdate = true
    return t
  }
  return { alb: array(albedo), detail: array(detail) }
}
