import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Point } from '../../src/maps/geometry.ts'
import { levels, type MapId } from '../../src/maps/index.ts'
import { ceilingAt } from '../../src/simulation/collision.ts'
import { Player, standingHeight } from '../../src/simulation/player.ts'
import { threads } from './threads.ts'

// How one gets from one place to the next. A leap has a run-up, a hop has none,
// and the legs are drawn up in the last two.
const moves = {
  run: { jump: false, runUp: 0, duck: false }, leap: { jump: true, runUp: 20, duck: false }, hop: { jump: true, runUp: 0, duck: false },
  tuck: { jump: true, runUp: 20, duck: true }, 'hop and tuck': { jump: true, runUp: 0, duck: true },
}

export interface Place extends Point {
  // How tall one can be there.
  height: number
  // The place before it in the list, and the way from there.
  from: number
  by: keyof typeof moves | 'start'
}

const ways = 12
// Places in one cell count as the same.
const cell = (p: Point) => `${Math.round(p.x / .5)},${Math.round(p.y / .25)},${Math.round(p.z / .5)}`

// Moves a body of the game in all directions from some places, as far as one
// leap, and returns where it came to stand. Without any it returns the starts.
export function expand({ map, places, first }: { map: MapId, places: readonly Place[], first: number }) {
  const { solids, spawns } = levels[map], found = new Map<string, Place>()
  const visit = ({ x, y, z }: Point, from: number, by: Place['by']) => {
    const key = cell({ x, y, z })
    if (!found.has(key)) found.set(key, { x, y, z, height: Math.min(standingHeight, ceilingAt(solids, { x, y, z }) - y), from, by })
  }
  if (!places.length) for (const start of Object.values(spawns)) visit(start, -1, 'start')

  for (const [i, place] of places.entries()) {
    for (let way = 0; way < ways; way++) for (const [name, { jump, runUp, duck }] of Object.entries(moves)) {
      const player = new Player({ ...place, yaw: way * 2 * Math.PI / ways }), by = name as Place['by']
      player.height = place.height
      let air = -1
      for (let t = 0; t < 110; t++) {
        const leap = jump && air < 0 && player.grounded && t >= runUp
        if (leap) air = t
        player.move(solids, { forward: 1, right: 0, walk: false, jump: leap, crouch: duck && air >= 0 && t - air < 45 })
        const stops = player.grounded && (jump ? air >= 0 && t > air + 4 : t > 30) || player.position.y < -30
        if (stops || player.grounded && !player.climbing && t % 4 === 0) visit(player.position, first + i, by)
        if (stops) break
      }
    }
  }
  return [...found.values()]
}

// Everywhere a player gets to from the starts of both sides, in the map of the
// checkout whose folder of the game this is.
export async function explore(map: MapId, root: string) {
  const pool = threads<typeof expand>(pathToFileURL(join(root, 'tools/shared/explore.ts')).href, 'expand')
  const places: Place[] = [], seen = new Set<string>(), size = 8
  try {
    let found = await pool.run([{ map, places: [], first: 0 }])
    for (let first = 0; ; ) {
      for (const place of found.flat()) {
        const key = cell(place)
        if (seen.has(key)) continue
        seen.add(key)
        places.push(place)
      }
      if (first === places.length) return places
      const jobs = Array.from({ length: Math.ceil((places.length - first) / size) }, (_, i) =>
        ({ map, places: places.slice(first + i * size, first + (i + 1) * size), first: first + i * size }))
      first = places.length
      found = await pool.run(jobs)
    }
  } finally {
    await pool.close()
  }
}

// Places of one list that the other lacks, in groups of neighbours, the largest first.
export function missing(places: readonly Place[], from: readonly Place[]) {
  const near = [-1, 0, 1], known = new Set<string>()
  const index = (p: Point) => cell(p).split(',').map(Number) as [number, number, number]
  for (const p of from) {
    const [x, y, z] = index(p)
    for (const a of near) for (const b of near) for (const c of near) known.add(`${x + a},${y + b},${z + c}`)
  }
  const fresh = new Map(places.filter(p => !known.has(cell(p))).map(p => [cell(p), p])), groups: Place[][] = []
  for (const key of fresh.keys()) {
    const group: Place[] = [], stack = [key]
    for (let next = stack.pop(); next; next = stack.pop()) {
      const place = fresh.get(next)
      if (!place) continue
      fresh.delete(next)
      group.push(place)
      const [x, y, z] = index(place)
      for (const a of near) for (const b of [-2, ...near, 2]) for (const c of near) stack.push(`${x + a},${y + b},${z + c}`)
    }
    if (group.length) groups.push(group)
  }
  return groups.sort((a, b) => b.length - a.length)
}
