import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { isDifficulty } from '../src/ai/difficulty.ts'
import { isMapId, mapIds } from '../src/maps/index.ts'
import { checkout, project } from './shared/paths.ts'
import type { Job, Outcome, play } from './shared/rounds.ts'
import { threads } from './shared/threads.ts'

const usage = `Plays many rounds between bots without drawing them and shows how often the attackers win.

  npm run balance -w @tatogames/signal-break -- [<map>...] [options]

  --rounds <n>        rounds for each map and skill (480)
  --skill <list>      easy, normal, hard, or some of them with commas (normal,hard)
  --against <folder>  another checkout of the repository with these tools in it`

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { rounds: { type: 'string', default: '480' }, skill: { type: 'string', default: 'normal,hard' }, against: { type: 'string' } },
})
const maps = positionals.length ? positionals.filter(isMapId) : mapIds, skills = values.skill.split(',').filter(isDifficulty)
const rounds = Number(values.rounds)
if (positionals.some(id => !isMapId(id)) || !skills.length || !(rounds >= 16)) {
  console.error(usage)
  process.exit(1)
}

// Poor, mixed and full equipment, as in the rounds of a match.
const purses = [800, 2500, 4500, 6500], parts = 8
const roots: (readonly [name: string, root: string])[] = [['here', project]]
if (values.against) roots.push(['there', checkout(values.against)])
const share = (list: readonly Outcome[]) => {
  const p = list.filter(r => r.winner === 'attacker').length / list.length
  return `${(100 * p).toFixed(1).padStart(5)} % ±${(196 * Math.sqrt(p * (1 - p) / list.length)).toFixed(1)}`
}

for (const map of maps) for (const [name, root] of roots) {
  const pool = threads<typeof play>(pathToFileURL(join(root, 'tools/shared/rounds.ts')).href, 'play')
  const jobs: Job[] = skills.flatMap(skill => purses.flatMap(credits => Array.from({ length: parts }, (_, part) =>
    ({ map, skill, credits, part, rounds: Math.ceil(rounds / purses.length / parts) }))))
  const outcomes = (await pool.run(jobs)).flatMap((list, i) => list.map(outcome => ({ ...outcome, ...jobs[i]! })))
  await pool.close()

  const seconds = outcomes.reduce((sum, r) => sum + r.seconds, 0) / outcomes.length
  const title = roots.length > 1 ? `${map} ${name}` : map
  console.log(`${title}: attackers win${share(outcomes)} of ${outcomes.length} rounds of ${seconds.toFixed(0)} s`)
  const groups = (key: 'skill' | 'credits' | 'target' | 'planted' | 'reason') => [...new Set(outcomes.map(r => r[key]))]
    .sort((a, b) => Number(a) - Number(b) || String(a).localeCompare(String(b)))
    .map(name => ({ name, list: outcomes.filter(r => r[key] === name) }))
  for (const key of ['skill', 'credits', 'target', 'planted'] as const)
    console.log(`  ${key.padEnd(8)}${groups(key).map(({ name, list }) => `${name}${share(list)}`).join(' | ')}`)
  console.log(`  ended by ${groups('reason').map(({ name, list }) => `${name} ${(100 * list.length / outcomes.length).toFixed(0)} %`).join(' | ')}`)
}
