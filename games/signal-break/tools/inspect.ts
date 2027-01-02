import { writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { isMapId, levels } from '../src/maps/index.ts'
import { explore, missing, type Place } from './shared/explore.ts'
import type { Finding, Place as At } from './shared/page.ts'
import { checkout, given, project } from './shared/paths.ts'
import { openStudio } from './shared/studio.ts'

const usage = `Finds out where a player can get to on a map, and what looks broken from there:
holes in walls and floors, and things without light.

  npm run inspect -w @tatogames/signal-break -- <map> [options]

  --against <folder>  another checkout of the repository with these tools in it.
                      Also lists the places that only one of both lets one reach.
  --out <file>        where to save pictures of the findings as one JPEG`

const { positionals: [map], values } = parseArgs({
  allowPositionals: true,
  options: { against: { type: 'string' }, out: { type: 'string', default: join(tmpdir(), 'signal-break-inspect.jpg') } },
})
if (!isMapId(map)) {
  console.error(usage)
  process.exit(1)
}
const level = levels[map], { east, south } = level.extent
const text = ({ x, y, z }: Place) => [x, y, z].map(v => v.toFixed(2)).join(', ')

// ---------------------------------------------------------------- where one gets to

const roots = [project, ...values.against ? [checkout(values.against)] : []]
const lists: Place[][] = []
for (const root of roots) lists.push(await explore(map, root))
const [places = [], before] = lists
const out = places.filter(({ x, y, z }) => Math.max(-x, -z, x - east, z - south) > 1 || y < level.extent.bottom - 5)
console.log(`${map}: ${places.length} places within reach, ${out.length} of them outside the map`)
if (out[0]) console.log(`  the first at ${text(out[0])} from ${text(places[out[0].from]!)} by a ${out[0].by}`)

const changes = before ? [['lost', missing(before, places), before], ['new', missing(places, before), places]] as const : []
for (const [what, groups, list] of changes) {
  console.log(`${what}: ${groups.reduce((sum, group) => sum + group.length, 0)} places in ${groups.length} areas`)
  for (const group of groups.slice(0, 12)) {
    const inside = new Set(group), first = group.find(p => p.from >= 0 && !inside.has(list[p.from]!)) ?? group[0]!
    const from = list[first.from], way = from ? `${text(from)} → ${text(first)}` : text(first)
    console.log(`  ${String(group.length).padStart(5)} at ${level.zone(first)}: ${way} by a ${first.by}`)
  }
}

// ---------------------------------------------------------------- what one sees from there

// One eye for every 2.4 m, near the middle of its square.
const eyes = new Map<string, { at: At, off: number }>()
for (const { x, y, z, height } of places) {
  const [u, v] = [x / 2.4, z / 2.4], key = `${Math.round(u)},${Math.round(y / .8)},${Math.round(v)}`
  const off = Math.hypot(u - Math.round(u), v - Math.round(v)), known = eyes.get(key)
  if (!known || off < known.off) eyes.set(key, { at: [x, y + height - .17, z], off })
}

const studio = await openStudio(map, { quality: 'performance', width: 1280, height: 720 })
try {
  await studio.call('calm')
  await studio.call('hideHands')
  const all = (await studio.call('scan', [...eyes.values()].map(({ at }) => at))).sort((a, b) => b.pixels - a.pixels)
  // Neighbouring places see the same thing. Keep the largest view of each.
  const found: (Finding & { times: number })[] = []
  for (const finding of all) {
    const same = found.find(f => f.kind === finding.kind && Math.hypot(...f.at.map((v, i) => v - finding.at[i]!)) < 2)
    if (same) same.times++
    else found.push({ ...finding, times: 1 })
  }

  for (const kind of ['hole', 'black'] as const) {
    const list = found.filter(f => f.kind === kind)
    console.log(`${kind === 'hole' ? 'holes' : 'black patches'}: ${list.length}, looking from ${eyes.size} places`)
    for (const [i, { pixels, eye, at, times }] of list.slice(0, 12).entries()) {
      const [from, to] = [eye, at].map(p => p.map(v => v.toFixed(2)).join(',')), material = await studio.call('material', eye, at)
      console.log(`  ${kind} ${i + 1}: ${to} (${material}), ${pixels} pixels from ${from}, seen ${times} times`)
    }
  }
  const shots = (['hole', 'black'] as const).flatMap(kind => found.filter(f => f.kind === kind).slice(0, 12)
    .map(({ eye, at }, i) => ({ label: `${kind} ${i + 1}`, eye, target: at })))
  if (shots.length) {
    const picture = await studio.call('sheet', shots, 480, 4)
    writeFileSync(given(values.out), Buffer.from(picture.slice(picture.indexOf(',') + 1), 'base64'))
    console.log(given(values.out))
  }
  for (const message of studio.messages()) console.warn(message)
} finally {
  await studio.close()
}
