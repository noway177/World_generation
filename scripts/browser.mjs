import { chromium } from 'playwright-core'
import { createServer } from 'vite'
export async function run(fn) {
  const server = await createServer({
    server: { host: '127.0.0.1', port: 5190, hmr: false },
    logLevel: 'error',
  })
  await server.listen()
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    headless: true,
    args: [
      '--enable-gpu',
      '--ignore-gpu-blocklist',
      '--use-angle=gl',
      '--enable-unsafe-swiftshader',
      '--disable-dev-shm-usage',
      '--enable-features=VulkanFromANGLE',
    ],
  })
  const page = await browser.newPage({ viewport: { width: 1550, height: 980 } })
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e)
    console.error(e)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
    console.log(m.type(), m.text().slice(0, 2000))
  })
  page.setDefaultTimeout(180000)
  try {
    await fn(page, server.resolvedUrls.local[0])
    if (errors.length) throw Error(errors.join('\n'))
  } finally {
    await browser.close()
    await server.close()
  }
}
