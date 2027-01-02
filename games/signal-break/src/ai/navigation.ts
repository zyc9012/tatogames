import { topAt, type Point, type Solid } from '../maps/geometry.ts'
import { around } from '../simulation/broadphase.ts'
import { radius, surfaceAt } from '../simulation/collision.ts'
import { crouchHeight, fallDamage, standingHeight, stepHeight } from '../simulation/player.ts'

// The steepest stair bed rises less than one step per cell. Leave half a
// cell diagonal beyond the player's radius for straightening paths.
const spacing = .375
const clearance = radius + spacing * Math.SQRT1_2

export interface Waypoint extends Point {
  vault?: Point
  // The vault is a one-way step off a ledge.
  drop?: boolean
  // The vault is a one-way jump over a low wall, taken in stride.
  hop?: boolean
  // The vault is the other end of this ladder.
  ladder?: Solid
  // The way here is too low to stand in.
  crouch?: boolean
}

// A window stands for every crossing: one that is taken blocks them all.
export type Obstruction = Point | 'window'

interface Cell extends Point {
  key: number
  neighbors: Cell[]
  low: boolean
  flight: Solid | undefined
  link?: { entry: Point, exit: Point, to: Cell, drop?: true, hop?: true, ladder?: Solid }
  search: number
  distance: number
  previous: Cell | undefined
}

function distance(a: Point, b: Point) {
  return Math.abs(a.x - b.x) + Math.abs(a.z - b.z)
}

export function separation(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

// Use the physical route, not the grid heuristic. Positions above and
// below a bridge can be a whole street apart.
export function routeLength(from: Point, path: readonly Waypoint[]) {
  let length = 0
  for (const step of path) {
    length += separation(from, step)
    if (step.vault) length += separation(step, step.vault)
    from = step.vault ?? step
  }
  return length
}

function clear(p: Point, solids: readonly Solid[], margin = clearance, height = standingHeight) {
  for (const s of solids) {
    if (s.bottom >= p.y + height) continue
    if (s.surface === 'paving') {
      // A route crossing the side of a ramp can drift half a cell uphill.
      // Reserve that rise on the grid, not when projecting real footsteps.
      const rise = surfaceAt(s, p) - p.y
      if (rise > 0 && rise + (margin - radius) * Math.hypot(s.dx, s.dz) > stepHeight) return false
    } else if (surfaceAt(s, p, margin) > p.y + .00001) return false
  }
  return true
}

// Cross grid boundaries in travel order. A clear sight line isn't enough:
// the entire segment must stay on connected floors, including under bridges.
function straight(a: Cell, b: Cell, width: number, blocked: ReadonlySet<Cell>) {
  const x = Math.abs(b.x - a.x)
  const z = Math.abs(b.z - a.z)
  const east = Math.sign(b.x - a.x)
  const south = Math.sign(b.z - a.z) * width
  let u = spacing / 2, v = spacing / 2
  let cell = a
  while (cell.key !== b.key) {
    const horizontal = u * z < v * x
    const key = cell.key + (horizontal ? east : south)
    const next = cell.neighbors.find(n => n.key === key)
    if (!next || blocked.has(next)) return false
    cell = next
    if (horizontal) u += spacing
    else v += spacing
  }
  return cell === b
}

function waypoints(goal: Cell, width: number, blocked: ReadonlySet<Cell>) {
  const path: Cell[] = []
  for (let cell: Cell | undefined = goal; cell; cell = cell.previous) path.push(cell)
  path.reverse()
  const turns: Waypoint[] = []
  const reach = ({ x, y, z, low }: Cell) => turns.push(low ? { x, y, z, crouch: true } : { x, y, z })
  let start = 0
  for (let i = 0; i < path.length; i++) {
    const { link, low } = path[i]!
    const next = path[i + 1]
    const leaps = !!link && link.to === next
    // Stop at the mouth of a crawlway to crouch before entering it.
    const mouth = !!next && next.low !== low
    if (next && !leaps && !mouth) continue

    // Pull each walking section taut, but never round off a takeoff.
    while (start < i) {
      let end = i
      while (end > start + 1 && !straight(path[start]!, path[end]!, width, blocked)) end--
      if (end < i) reach(path[end]!)
      start = end
    }
    if (leaps) {
      const { entry, exit, drop, hop, ladder } = link
      turns.push({ ...entry, vault: exit, ...(drop && { drop }), ...(hop && { hop }), ...(ladder && { ladder }) })
      start = i + 1
    } else if (mouth) reach(path[i]!)
  }
  reach(goal)
  return turns
}

interface Details {
  // Floors that also keep the cells where a bot has to crouch.
  crawlways?: readonly Solid[]
  // Smooth beds under treads.
  flights?: readonly Solid[]
}

// A tread stands up to a riser above its bed. Join a stair at its ends, or
// where its side is still level with the ground, not halfway up.
function joins(a: Cell, b: Cell, alongX: boolean) {
  const rise = Math.abs(a.y - b.y)
  const flight = a.flight ?? b.flight
  if (a.flight === b.flight || !flight || Math.abs(flight.dx) > Math.abs(flight.dz) === alongX) return rise <= stepHeight
  return rise < .04
}

export class Navigation {
  private readonly columns = new Map<number, Cell[]>()
  private readonly world: readonly Solid[]
  private readonly width: number
  private readonly height: number
  private search = 0

  constructor(world: readonly Solid[], floors: readonly Solid[], { crawlways = [], flights = [] }: Details = {}) {
    this.world = world
    this.height = crawlways.length ? crouchHeight : standingHeight
    const west = Math.min(...floors.map(s => s.x0))
    const east = Math.max(...floors.map(s => s.x1))
    this.width = Math.ceil((east - west) / spacing) + 3

    for (const floor of floors) {
      const near = world.filter(s => s !== floor && s.x0 <= floor.x1 + clearance && s.x1 >= floor.x0 - clearance &&
        s.z0 <= floor.z1 + clearance && s.z1 >= floor.z0 - clearance)
      const d = floor.diagonal
      const flight = flights.find(f => f === floor)
      for (let row = Math.ceil(floor.z0 / spacing); row <= floor.z1 / spacing; row++) {
        for (let col = Math.ceil(floor.x0 / spacing); col <= floor.x1 / spacing; col++) {
          const x = col * spacing, z = row * spacing
          if (d && d.x * x + d.z * z > d.limit) continue
          const y = topAt(floor, x, z)
          const key = row * this.width + col
          const column = this.columns.get(key) ?? []
          if (column.some(c => Math.abs(c.y - y) <= stepHeight)) continue
          const low = !clear({ x, y, z }, near)
          if (low && !(crawlways.includes(floor) && clear({ x, y, z }, near, clearance, crouchHeight))) continue
          column.push({ x, y, z, key, low, flight, neighbors: [], search: 0, distance: 0, previous: undefined })
          this.columns.set(key, column)
        }
      }
    }

    for (const column of this.columns.values()) {
      for (const cell of column) {
        for (const key of [cell.key - 1, cell.key - this.width]) {
          const other = this.columns.get(key)?.find(c => joins(c, cell, key === cell.key - 1))
          if (!other) continue
          cell.neighbors.push(other)
          other.neighbors.push(cell)
        }
      }
    }
  }

  private nearby(p: Point, visit: (cell: Cell, d: number) => void) {
    const key = Math.round(p.z / spacing) * this.width + Math.round(p.x / spacing)
    for (let j = -3; j <= 3; j++) {
      for (let i = -3; i <= 3; i++) {
        const column = this.columns.get(key + j * this.width + i)
        if (!column) continue
        for (const cell of column) visit(cell, (cell.x - p.x) ** 2 + (cell.z - p.z) ** 2)
      }
    }
  }

  private nearest(p: Point) {
    // A shoulder sliding along a wall can leave the conservative grid.
    // Project only from a legal stance, never through a wall or onto a roof.
    if (!clear(p, around(this.world, p.x, p.z), radius, this.height)) return
    let best: Cell | undefined
    let limit = 1
    this.nearby(p, (cell, horizontal) => {
      const d = horizontal + (cell.y - p.y) ** 2
      if (d < limit && Math.abs(cell.y - p.y) < .5) {
        best = cell
        limit = d
      }
    })
    return best
  }

  canStand(point: Point) {
    return !!this.nearest(point)
  }

  // Where somebody can stand to get at what lies there, maybe right at a wall.
  footing(point: Point) {
    const around = Array.from({ length: 8 }, (_, i) => i * Math.PI / 4)
      .map(angle => ({ x: point.x + .45 * Math.cos(angle), y: point.y, z: point.z + .45 * Math.sin(angle) }))
    return [point, ...around].find(p => this.canStand(p))
  }

  linkWindow(entry: Point, exit: Point) {
    const a = this.nearest(entry), b = this.nearest(exit)
    if (!a || !b || a === b) throw new Error('Unreachable window approach')
    a.link = { entry, exit, to: b }
    b.link = { entry: exit, exit: entry, to: a }
    a.neighbors.push(b)
    b.neighbors.push(a)
  }

  // Step off a ledge at the entry and land near the exit, with no way back.
  linkDrop(entry: Point, exit: Point) {
    const a = this.nearest(entry), b = this.nearest(exit)
    if (!a || !b || a.y - b.y < stepHeight) throw new Error('Unreachable drop')
    a.link = { entry, exit, to: b, drop: true }
    a.neighbors.push(b)
  }

  // Jump over a low wall that stands halfway between the entry, where one takes
  // off, and the exit. It may be too high from there, so there is no way back.
  linkHop(entry: Point, exit: Point) {
    const a = this.nearest(entry), b = this.nearest(exit)
    if (!a || !b || a === b) throw new Error('Unreachable wall')
    a.link = { entry, exit, to: b, hop: true }
    a.neighbors.push(b)
  }

  // Both ends of a ladder, one body away from its rungs and from its top.
  linkLadder(ladder: Solid) {
    const { facing, x0, z0, x1, z1, bottom, top } = ladder
    if (!facing) throw new Error('A ladder needs a side to climb')
    const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2]
    const foot = { x: x + .72 * facing.x, y: bottom, z: z + .72 * facing.z }
    const head = { x: x - .66 * facing.x, y: top, z: z - .66 * facing.z }
    const a = this.nearest(foot), b = this.nearest(head)
    if (!a || !b || a.link || b.link) throw new Error(`Unreachable ladder at ${x}, ${z}`)
    a.link = { entry: foot, exit: head, to: b, ladder }
    b.link = { entry: head, exit: foot, to: a, ladder }
    a.neighbors.push(b)
    b.neighbors.push(a)
  }

  walkingDistance(start: Point, destination: Point) {
    const path = this.route(start, destination)
    return path ? routeLength(start, path) : Infinity
  }

  // What a crossing costs on top of its length, in metres of running.
  private toll({ entry, exit, drop, hop, ladder }: NonNullable<Cell['link']>) {
    if (ladder) return 1.5 + Math.abs(exit.y - entry.y)
    // One can jump off a roof in a hurry, but not to save a few steps.
    return drop || hop ? 1.5 + 1.2 * fallDamage(entry.y - exit.y) : 4.5
  }

  route(start: Point, destination: Point, obstruction?: Obstruction) {
    const origin = this.nearest(start), goal = this.nearest(destination)
    if (!origin || !goal) return
    const blocked = new Set<Cell>()
    if (obstruction && obstruction !== 'window') {
      this.nearby(obstruction, (cell, d) => {
        if (cell !== origin && d < 1 && Math.abs(cell.y - obstruction.y) < standingHeight) blocked.add(cell)
      })
      if (blocked.has(goal)) return
    }
    const search = ++this.search
    origin.previous = undefined
    origin.search = search
    origin.distance = 0
    const open = [{ cell: origin, score: distance(origin, goal) }]

    // Four-connected A*. Charge for lining up and jumping twice, so a
    // window is a shortcut from the back of the site, not from its doors.
    // Crawling is about as slow as walking two and a half times as far.
    while (open.length) {
      const { cell } = open.pop()!
      if (cell === goal) return waypoints(cell, this.width, blocked)
      for (const next of cell.neighbors) {
        if (blocked.has(next)) continue
        const link = cell.link?.to === next ? cell.link : undefined
        if (link && obstruction === 'window') continue
        const cost = cell.distance + (link ? distance(cell, next) + this.toll(link) : next.low ? spacing * 2.5 : spacing)
        if (next.search === search && next.distance <= cost) continue
        next.search = search
        next.distance = cost
        next.previous = cell

        const score = cost + distance(next, goal)
        let lo = 0, hi = open.length
        while (lo < hi) {
          const mid = (lo + hi) >>> 1
          if (open[mid]!.score < score) hi = mid
          else lo = mid + 1
        }
        open.splice(lo, 0, { cell: next, score })
      }
    }
    return undefined
  }
}
