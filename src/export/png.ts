// Explicit PNG truecolour (type 2), 8 bits/channel. Browser canvas encoders
// may append an opaque fourth channel even when alpha is disabled.
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  let v = i
  for (let j = 0; j < 8; j++) v = (v >>> 1) ^ (v & 1 ? 0xedb88320 : 0)
  return v
})
function chunk(name: string, data: Uint8Array) {
  const b = new Uint8Array(data.length + 12),
    view = new DataView(b.buffer)
  view.setUint32(0, data.length)
  b.set(new TextEncoder().encode(name), 4)
  b.set(data, 8)
  let crc = 0xffffffff
  for (let i = 4; i < b.length - 4; i++) crc = (crc >>> 8) ^ table[(crc ^ b[i]) & 255]
  view.setUint32(b.length - 4, crc ^ 0xffffffff)
  return b
}
export async function png(a: Uint8Array, w: number, h: number) {
  if (a.length !== 4 * w * h) throw Error('Dimensions PNG incohérentes')
  const header = new Uint8Array(13),
    meta = new DataView(header.buffer)
  meta.setUint32(0, w)
  meta.setUint32(4, h)
  header[8] = 8
  header[9] = 2
  const raw = new Uint8Array(h * (3 * w + 1))
  let j = 0,
    k = 0
  for (let y = 0; y < h; y++) {
    // Sub filter. All operations are modulo 256.
    raw[k++] = 1
    let red = 0,
      green = 0,
      blue = 0
    for (let x = 0; x < w; x++, j += 4) {
      raw[k++] = a[j] - red
      raw[k++] = a[j + 1] - green
      raw[k++] = a[j + 2] - blue
      red = a[j]
      green = a[j + 1]
      blue = a[j + 2]
    }
  }
  const compressed = await new Response(
    new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))
  ).arrayBuffer()
  const output = new Uint8Array(57 + compressed.byteLength)
  output.set([137, 80, 78, 71, 13, 10, 26, 10])
  output.set(chunk('IHDR', header), 8)
  output.set(chunk('IDAT', new Uint8Array(compressed)), 33)
  output.set(chunk('IEND', new Uint8Array(0)), output.length - 12)
  return output
}
