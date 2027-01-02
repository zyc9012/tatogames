import { impactMaterial, materialOf, type Material, type Point, type Solid } from '../maps/geometry.ts'
import { filled, trace, type Contact } from './collision.ts'
import { intersect, type HitZone } from './damage.ts'
import type { Fighter } from './fighter.ts'

// CS2 reckons in inches, and with these figures for what a bullet meets.
const inch = .0254
const ease: Record<Material, number> = {
  wood: .9, timber: .5, tub: .01, clay: .95, concrete: .5, stone: .5, brick: .47, sand: .3, glass: .99,
  sheet: .5, iron: .27, barrel: .01,
}
const flesh = .9
// How much of a body lies in the way. The volumes that count as hits are wider.
const body = .3
const range = 180
const passes = 4

const stride = 4 * inch
const deepest = 90 * inch

// Where a bullet leaves what it went into. Probe ahead in short steps until
// there is air, and look back from there.
function wayOut(world: readonly Solid[], at: Point, dir: Point, entry: Contact): Contact | undefined {
  for (let d = stride; d <= deepest; d += stride) {
    const p = { x: at.x + dir.x * d, y: at.y + dir.y * d, z: at.z + dir.z * d }
    if (filled(world, p)) continue
    const face = trace(world, p, { x: -dir.x, y: -dir.y, z: -dir.z }, 0, d)
    return face ? { ...face, distance: d - face.distance } : { ...entry, distance: 0 }
  }
  return undefined
}

export interface Bullet {
  damage: number
  // What the gun gives it to get through things.
  power: number
}

export interface Mark {
  point: Point
  normal: Point
  material: ReturnType<typeof impactMaterial>
}

interface Flight {
  end: Point
  // Where it went into walls and came out of them, in turn.
  marks: Mark[]
  hits: { victim: Fighter, zone: HitZone, point: Point, share: number, through: boolean }[]
  // The share of its force that is left at the limit.
  share: number
}

// Follow a bullet through everything that it can get through. As in CS2 each
// thing takes a share of what is left, a toll that depends on the gun, and more
// the thicker it is. A teammate takes no harm, but stops it.
export function fly(world: readonly Solid[], roster: readonly Fighter[], shooter: Fighter, eye: Point, dir: Point,
  { damage, power }: Bullet, limit = range): Flight {
  const marks: Flight['marks'] = [], hits: Flight['hits'] = []
  const met = new Set([shooter])
  const at = (distance: number) => ({ x: eye.x + dir.x * distance, y: eye.y + dir.y * distance, z: eye.z + dir.z * distance })
  const stop = (end: Point, share = 0): Flight => ({ end, marks, hits, share })
  let left = damage
  let more = passes
  const pass = (modifier: number, thickness: number, share = .16) => {
    left -= left * share + (11.25 / power + (thickness / inch) ** 2 / 24) / modifier
    return more-- > 0 && left >= 1
  }

  for (let from = 0; ;) {
    const wall = trace(world, at(from), dir, 0, limit - from)
    const reach = wall ? from + wall.distance : limit
    const bodies = roster.filter(f => f.health > 0 && !met.has(f)).map(victim => ({ victim, ...intersect(eye, dir, victim) }))
      .filter(({ distance }) => distance < reach).sort((a, b) => a.distance - b.distance)
    for (const { victim, zone, distance } of bodies) {
      met.add(victim)
      const point = at(Math.max(from, distance))
      if (victim.team === shooter.team) return stop(point)
      hits.push({ victim, zone, point, share: left / damage, through: marks.length + hits.length > 0 })
      if (!pass(flesh, body)) return stop(point)
    }

    const point = at(reach)
    if (!wall) return stop(point, left / damage)
    marks.push({ point, normal: wall.normal, material: impactMaterial(wall.solid) })
    const exit = more ? wayOut(world, point, dir, wall) : undefined
    if (!exit) return stop(point)
    const [into, outOf] = [materialOf(wall.solid), materialOf(exit.solid)]
    // Boards on both sides are taken for a box with air between them.
    const light = into === 'glass' || (into === 'wood' && outOf === 'wood')
    if (!pass(light ? 3 : (ease[into] + ease[outOf]) / 2, exit.distance, into === 'glass' ? .05 : .16)) return stop(point)
    from = reach + exit.distance
    marks.push({ point: at(from), normal: exit.normal, material: impactMaterial(exit.solid) })
    if (from >= limit) return stop(at(from))
  }
}
