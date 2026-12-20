import { copyFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { build, createServer, preview } from 'vite'

import { catalog, gameId } from './catalog.ts'

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    host: { type: 'string', default: '127.0.0.1' },
    port: { type: 'string' },
    strictPort: { type: 'boolean' },
    open: { type: 'boolean' },
  },
})

const [command, target] = positionals

if (positionals.length > 2 || (target && (command !== 'dev' || !gameId.test(target) ||
  !existsSync(join('games', target, 'index.html'))))) {
  throw new Error('Usage: npm run dev -- [game-id]')
}

if (command === 'preview' || command === 'dev') {
  const port = Number(values.port ?? (command === 'dev' ? 5173 : 4173))
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`Invalid port: ${values.port}`)

  const options = {
    host: values.host,
    port,
    strictPort: values.strictPort ?? false,
    open: target ? `/games/${target}/` : values.open ?? false,
  }

  if (command === 'preview') {
    const server = await preview({ appType: 'mpa', preview: options })
    server.printUrls()
  } else {
    const server = await createServer({
      appType: 'mpa',
      server: options,

      plugins: [{
        name: 'tatogames-catalog',
        config: () => ({ define: { __GAMES__: JSON.stringify(catalog()) } }),
        configureServer(server) {
          server.watcher.on('all', (_event, file) => {
            if (file.endsWith('game.json')) void server.restart()
          })
        },
      }],
    })

    await server.listen()
    server.printUrls()
  }
} else if (command === 'build') {
  const games = catalog()

  // Separate Vite builds prevent the lobby and other games from preloading an engine.
  await build({ base: './', define: { __GAMES__: JSON.stringify(games) } })

  for (const { id, cover } of games) {
    const root = join('games', id)
    const outDir = resolve('dist', root)
    await build({ root, base: './', build: { outDir, emptyOutDir: true } })
    copyFileSync(join(root, cover), join(outDir, cover))
  }
} else {
  throw new Error(`Unknown site command: ${command}`)
}
