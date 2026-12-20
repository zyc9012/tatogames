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

  const input: Record<string, string> = { 'assets/lobby': resolve('index.html') }
  for (const { id } of games) input[`games/${id}/game`] = resolve('games', id, 'index.html')

  // Keep engines cacheable even with one consumer. Add-ons used by only some
  // entries must not become mandatory downloads for every game on that engine.
  const engines = [
    { name: 'phaser', test: /[\\/]node_modules[\\/]phaser[\\/]/, entriesAware: true },
    { name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/, entriesAware: true },
  ]

  const libraries = [...engines, { name: 'platform', test: /[\\/]packages[\\/]platform[\\/]/ }]

  await build({
    appType: 'mpa',
    base: './',
    define: { __GAMES__: JSON.stringify(games) },

    build: {
      rolldownOptions: {
        input,
        output: {
          entryFileNames: '[name]-[hash].js',
          codeSplitting: { groups: engines },
          chunkFileNames({ moduleIds }) {
            // Don't put the list of importing games in a shared chunk's cache key.
            const library = libraries.find(group => moduleIds.some(id => group.test.test(id)))
            return `assets/${library?.name ?? '[name]'}-[hash].js`
          },
        },
      },
    },
  })

  for (const { id, cover } of games) {
    const path = join('games', id, cover)
    copyFileSync(path, join('dist', path))
  }
} else {
  throw new Error(`Unknown site command: ${command}`)
}
