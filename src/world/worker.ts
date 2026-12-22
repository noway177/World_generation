import { populate } from './assets'
import { generate } from './layout'
import { buildGrid } from './surface'
self.onmessage = (e) => {
  try {
    const world = generate(e.data.config, e.data.fit),
      grid = buildGrid(world)
    const batches = populate(world, grid)
    self.postMessage(
      { world, grid, batches },
      {
        transfer: [
          ...Object.values(grid).map((a) => a.buffer),
          ...batches.flatMap((m) => [
            m.position.buffer,
            m.uv.buffer,
            m.color.buffer,
            m.index.buffer,
            m.transforms.buffer,
            m.tints.buffer,
          ]),
        ],
      }
    )
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
