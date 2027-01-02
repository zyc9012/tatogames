import { parseArgs } from 'node:util'
import { isMapId, mapIds } from '../src/maps/index.ts'
import { presets, type Quality } from '../src/render/quality.ts'
import { checkout, project } from './shared/paths.ts'
import { openStudio } from './shared/studio.ts'

const usage = `Measures how long a frame takes at 1920 × 1080 in every quality.

  npm run frames -w @tatogames/signal-break -- [<map>...] [options]

  --turns <n>         how often to measure; both checkouts take turns (5)
  --against <folder>  another checkout of the repository with these tools in it`

const { positionals, values } = parseArgs({
  allowPositionals: true, options: { turns: { type: 'string', default: '5' }, against: { type: 'string' } },
})
const maps = positionals.length ? positionals.filter(isMapId) : mapIds, turns = Number(values.turns)
if (positionals.some(id => !isMapId(id)) || !(turns >= 1)) {
  console.error(usage)
  process.exit(1)
}

const roots = [project, ...values.against ? [checkout(values.against)] : []]
const middle = (list: number[]) => list.sort((a, b) => a - b)[list.length >> 1]!
for (const map of maps) for (const quality of Object.keys(presets) as Quality[]) {
  const studios = await Promise.all(roots.map(root => openStudio(map, { root, quality, width: 1920, height: 1080 })))
  try {
    // The first frames compile shaders and fill the caches.
    for (const { call } of studios) await call('time', 32)
    const times = studios.map((): number[] => []), load: string[] = []
    for (let turn = 0; turn < turns; turn++) for (const i of turn % 2 ? [...studios.keys()].reverse() : studios.keys()) {
      const { median, calls, triangles } = await studios[i]!.call('time', 64)
      times[i]!.push(median)
      load[i] = `${calls.toFixed(0)} calls, ${(triangles / 1e6).toFixed(2)} M triangles`
    }
    const [here, there] = times.map(middle) as [number, number | undefined]
    console.log(`${map.padEnd(10)} ${quality.padEnd(12)} ${here.toFixed(2)} ms, ${load[0]}` + (there === undefined ? '' :
      `; there ${there.toFixed(2)} ms, ${load[1]}; here ${(100 * (here / there - 1)).toFixed(1)} %`))
    for (const message of new Set(studios.flatMap(({ messages }) => messages()))) console.warn(message)
  } finally {
    await Promise.all(studios.map(({ close }) => close()))
  }
}
