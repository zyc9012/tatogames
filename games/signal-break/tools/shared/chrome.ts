import { realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { project } from './paths.ts'

// An empty page in a Chrome of its own, on a private server for one checkout of
// the game. It shares nothing with the dev server or the player's browser.
export async function openPage(root = project, { width = 1280, height = 720 } = {}) {
  const repository = resolve(root, '../..')
  const server = await createServer({
    root, configFile: false, appType: 'mpa', logLevel: 'error', optimizeDeps: { noDiscovery: true },
    // In a git worktree the modules may be a link to those of the main checkout.
    server: { host: '127.0.0.1', port: 0, hmr: false, fs: { allow: [repository, realpathSync(resolve(repository, 'node_modules'))] } },
  })
  try {
    await server.listen()
    const address = server.httpServer?.address()
    if (!address || typeof address === 'string') throw new Error('Unable to start the server')
    const browser = await chromium.launch({ channel: 'chrome' })
    const page = await browser.newPage({ viewport: { width, height } })

    const errors: string[] = [], warnings: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text())
      else if (message.type() === 'warning') warnings.push(message.text())
    })
    await page.route('**/empty', route => route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><link rel="icon" href="data:,"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style>
        <canvas width="${width}" height="${height}"></canvas>`,
    }))
    await page.goto(`http://127.0.0.1:${address.port}/empty`)
    return {
      page, errors, warnings,
      async close() {
        await browser.close()
        await server.close()
      },
    }
  } catch (error) {
    await server.close()
    throw error
  }
}
