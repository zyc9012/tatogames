import { parseArgs } from 'node:util'
import { isMapId, mapIds } from '../src/maps/index.ts'
import { openStudio } from './shared/studio.ts'

const usage = `Plays whole rounds with the real renderer on both sides of a map. It fails on errors
of scripts, shaders or WebGL and on black squares, which undefined numbers leave.

  npm run soak -w @tatogames/signal-break -- [<map>...] [--rounds <n>]   (4 on each side)`

const { positionals, values } = parseArgs({ allowPositionals: true, options: { rounds: { type: 'string', default: '4' } } })
const maps = positionals.length ? positionals.filter(isMapId) : mapIds, rounds = Number(values.rounds)
if (positionals.some(id => !isMapId(id)) || !(rounds >= 1)) {
  console.error(usage)
  process.exit(1)
}

for (const map of maps) for (const side of ['attacker', 'defender'] as const) {
  const studio = await openStudio(map, { side, width: 640, height: 360 })
  try {
    const { rounds: played, frames, squares, error } = await studio.call('soak', rounds)
    const messages = studio.messages()
    console.log(`${map} as ${side}: ${played} rounds, ${frames} frames, ${squares} black squares, WebGL error ${error}`)
    for (const message of messages) console.error(message)
    if (squares || error || messages.length) process.exitCode = 1
  } finally {
    await studio.close()
  }
}
