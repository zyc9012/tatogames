import { inside, footprint, topAt, type Solid } from '../geometry.ts'
import { decks, lintels, rooms } from './layout.ts'
import { corners, crawlway, drainCover, floors, mx, mz, planSize, scale } from './plan.ts'
import { blocks, type Lot } from './town.ts'

// Level of the river beyond the quay.
export const river = -1.6

// One face of the town, from the ground in front of it to its top. Ends run
// from left to right as seen from the front, with heights at both of them.
export interface Elevation {
  // The lot behind the face, or the raised floor that ends here.
  lot: Lot | undefined
  behind: Solid | undefined
  // The floor in front, or the lower roof of another lot.
  floor: Solid | undefined
  a: readonly [x: number, z: number]
  b: readonly [x: number, z: number]
  normal: readonly [x: number, z: number]
  low: readonly [number, number]
  high: readonly [number, number]
}

interface Cell {
  lot?: Lot
  floor?: Solid
}

// The house over the drain fills the gap that its hollow leaves in the lots.
const house: Lot = { kind: 'house', x0: 358, z0: 524, x1: 368, z1: 565, top: 8.2 }
const cover: Solid = { ...drainCover, surface: 'paving' }

const planX = (x: number) => Math.round(x / scale) + 43
const planZ = (z: number) => Math.round(z / scale) + 32

function survey() {
  const cells: (Cell | undefined)[] = new Array(planSize * planSize)
  const each = (s: Solid, visit: (at: number, x: number, z: number) => void) => {
    for (let z = planZ(s.z0); z < planZ(s.z1); z++) {
      for (let x = planX(s.x0); x < planX(s.x1); x++) visit(z * planSize + x, mx(x + .5), mz(z + .5))
    }
  }
  const within = (s: Solid) => {
    const outline = footprint(s).reverse()
    return (x: number, z: number) => !s.diagonal || inside(outline, { x, y: 0, z })
  }
  for (const { solid, lot } of blocks) {
    const cell = { lot }
    each(solid, at => { cells[at] = cell })
  }
  for (const floor of floors) {
    const cell = { floor }
    const covers = within(floor)
    each(floor, (at, x, z) => { if (covers(x, z)) cells[at] = cell })
  }

  // A corner's wall half belongs to whichever lot lies behind it.
  for (const wall of corners) {
    const { x, z } = wall.diagonal!
    const covers = within(wall)
    const beside = [[planX((wall.x0 + wall.x1) / 2), z < 0 ? planZ(wall.z1) : planZ(wall.z0) - 1],
      [x < 0 ? planX(wall.x1) : planX(wall.x0) - 1, planZ((wall.z0 + wall.z1) / 2)]] as const
    const lot = beside.map(([px, pz]) => cells[pz * planSize + px]?.lot).find(l => l)
    if (!lot) throw new Error(`No lot behind the corner at ${wall.x0}, ${wall.z0}`)
    const cell = { lot }
    each(wall, (at, px, pz) => { if (covers(px, pz)) cells[at] = cell })
  }
  for (const [area, cell] of [[cover, { floor: cover }], [house, { lot: house }]] as const) {
    const [x0, z0, x1, z1] = area === cover ? [358, 488, 368, 524] : [house.x0, house.z0, house.x1, house.z1]
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) cells[z * planSize + x] = cell
  }
  return cells
}

export const cells = survey()
const height = (cell: Cell | undefined, x: number, z: number) =>
  cell?.lot ? cell.lot.top : cell?.floor ? topAt(cell.floor, mx(x), mz(z)) : river

// Which half of a corner square a cell belongs to does not make an edge.
export const cornerOf = new Map<number, Solid>()
for (const s of corners) {
  for (let z = planZ(s.z0); z < planZ(s.z1); z++) for (let x = planX(s.x0); x < planX(s.x1); x++) cornerOf.set(z * planSize + x, s)
}

// Squares are too coarse at the sharp end of a corner: check the exact half.
const halves = new Map<Solid, { open: Cell, shut: Cell }>(corners.map(wall => {
  const open = floors.find(f => f.diagonal && f.x0 === wall.x0 && f.z0 === wall.z0 && f.x1 === wall.x1 && f.z1 === wall.z1)!
  return [wall, { open: { floor: open }, shut: { lot: cellBehind(wall) } }]
}))

export function misplaced(x: number, z: number) {
  const at = Math.floor(z) * planSize + Math.floor(x)
  const wall = cornerOf.get(at)
  if (!wall) return false
  const { x: nx, z: nz, limit } = wall.diagonal!
  return !!cells[at]?.lot !== (mx(x) * nx + mz(z) * nz < limit)
}

// What really lies beside a grid line, in either half of a corner square.
function beside(vertical: boolean, line: number, k: number) {
  const [x, z] = vertical ? [line, k] : [k, line]
  const cell = cells[Math.floor(z) * planSize + Math.floor(x)]
  if (!misplaced(x, z)) return cell
  const wall = cornerOf.get(Math.floor(z) * planSize + Math.floor(x))!
  return halves.get(wall)![cell?.lot ? 'open' : 'shut']
}

const alike = (a: Cell | undefined, b: Cell | undefined) => a?.lot === b?.lot && a?.floor === b?.floor

function edges() {
  const out: Elevation[] = []
  // Walk every grid line. Cells before and after it face each other.
  for (const vertical of [true, false]) {
    for (let line = 1; line < planSize; line++) {
      let open: { near: Cell | undefined, far: Cell | undefined, from: number } | undefined
      const at = (k: number, side: number) => vertical ? k * planSize + line - 1 + side : (line - 1 + side) * planSize + k
      const close = (to: number) => {
        if (!open) return
        const { near, far, from } = open
        open = undefined
        const point = (k: number): [number, number] => vertical ? [line, k] : [k, line]
        const ends = [point(from), point(to)] as const
        const h = [near, far].map(c => ends.map(([x, z]) => height(c, x, z)))
        const rises = [0, 1].map(i => h[0]![i]! - h[1]![i]!) as [number, number], rise = (rises[0] + rises[1]) / 2
        if (Math.abs(rise) < (rises[0] * rises[1] < 0 ? .015 : .004)) return
        const [back, front] = rise > 0 ? [near, far] : [far, near]
        if (!front && !back?.lot) return
        const [high, low] = rise > 0 ? [h[0]!, h[1]!] : [h[1]!, h[0]!]
        const out1 = rise > 0 ? 1 : -1
        const normal = (vertical ? [out1, 0] : [0, out1]) as [number, number]
        // Going south is to the right for a face looking west, to the left for one looking east.
        const flip = vertical ? out1 > 0 : out1 < 0
        const [i, j] = flip ? [1, 0] : [0, 1]
        out.push({
          lot: back?.lot, behind: back?.floor, floor: front?.floor, normal,
          a: [mx(ends[i]![0]), mz(ends[i]![1])], b: [mx(ends[j]![0]), mz(ends[j]![1])],
          low: [low[i]!, low[j]!], high: [high[i]!, high[j]!],
        })
      }
      for (let k = 0; k < planSize; k++) {
        const near = beside(vertical, line - .1, k + .5)
        const far = beside(vertical, line + .1, k + .5)
        const inner = cornerOf.get(at(k, 0)), both = inner && halves.get(inner)
        // Raised ground may reach into the square of a corner.
        const halved = (cell: Cell | undefined) => !!both && (cell?.floor ? cell.floor === both.open.floor : cell?.lot === both.shut.lot)
        const same = near === far || (near?.floor && near.floor === far?.floor) || (near?.lot && near.lot === far?.lot)
          || (inner && inner === cornerOf.get(at(k, 1)) && halved(near) && halved(far))
        if (open && (same || !alike(open.near, near) || !alike(open.far, far))) close(k)
        if (!same && !open) open = { near, far, from: k }
      }
      close(planSize)
    }
  }

  // The slanted side of each corner faces the open half of its square.
  for (const wall of corners) {
    const { x, z, limit } = wall.diagonal!
    const ends = footprint(wall).filter(([px, pz]) => Math.abs(px * x + pz * z - limit) < 1e-6)
    if (ends.length !== 2) throw new Error('Invalid corner')
    // The diagonal's own normal points out of the wall.
    const right = [z, -x]
    const along = ([x, z]: readonly number[]) => x! * right[0]! + z! * right[1]!
    const [a, b] = ends.sort((p, q) => along(p) - along(q)) as [[number, number], [number, number]]
    const front = floors.find(f => f.diagonal && f.x0 === wall.x0 && f.z0 === wall.z0 && f.x1 === wall.x1 && f.z1 === wall.z1)!
    const { lot } = cells[planZ((wall.z0 + wall.z1) / 2 + z * -.01) * planSize + planX((wall.x0 + wall.x1) / 2 + x * -.01)] ?? {}
    const back = lot ?? cellBehind(wall)
    out.push({
      lot: back, behind: undefined, floor: front, normal: [x, z], a, b,
      low: [topAt(front, ...a), topAt(front, ...b)], high: [back.top, back.top],
    })
  }
  return out
}

export function cellBehind(wall: Solid): Lot {
  const outline = footprint(wall)
  const x = outline.reduce((n, p) => n + p[0], 0) / outline.length
  const z = outline.reduce((n, p) => n + p[1], 0) / outline.length
  const lot = cells[Math.floor(z / scale + 32) * planSize + Math.floor(x / scale + 43)]?.lot
  if (!lot) throw new Error(`No lot at ${x}, ${z}`)
  return lot
}

// The sides of the drain belong to the passage, not to the street above it.
// The walls at its ends start over the openings.
function besideDrain(e: Elevation) {
  if (!e.floor || !crawlway.includes(e.floor)) return [e]
  const [z0, z1] = [Math.min(e.a[1], e.b[1]), Math.max(e.a[1], e.b[1])]
  if (z0 < mz(565) && z1 > mz(488)) return []
  const mouth = z0 === z1 && (z0 === mz(488) || z0 === mz(565))
  return [mouth ? { ...e, low: [drainCover.bottom, drainCover.bottom] as const } : e]
}

// Whether a face stands in a room, judged by its middle.
export function indoors({ a, b, normal, low }: Elevation) {
  return roomAt((a[0] + b[0]) / 2 + normal[0] * .2, (low[0] + low[1]) / 2 + .1, (a[1] + b[1]) / 2 + normal[1] * .2)
}

// A wall that runs through a doorway is dressed as two, one of them outdoors.
function cutAtDoors(e: Elevation) {
  const k = e.normal[0] ? 1 : 0
  for (const s of lintels) {
    const [from, to] = k ? [s.z0, s.z1] : [s.x0, s.x1]
    const beside = Math.min(...(k ? [s.x0, s.x1] : [s.z0, s.z1]).map(edge => Math.abs(edge - e.a[1 - k]!)))
    const t = ((from + to) / 2 - e.a[k]!) / (e.b[k]! - e.a[k]!)
    if (to - from > 1 || beside > .3 || t < .05 || t > .95 || (e.normal[0] && e.normal[1])) continue
    const middle = ([p, q]: readonly [number, number]) => p + (q - p) * t
    const at = [e.a[0] + (e.b[0] - e.a[0]) * t, e.a[1] + (e.b[1] - e.a[1]) * t] as const
    const [low, high] = [middle(e.low), middle(e.high)]
    const parts: Elevation[] = [{ ...e, b: at, low: [e.low[0], low], high: [e.high[0], high] },
      { ...e, a: at, low: [low, e.low[1]], high: [high, e.high[1]] }]
    if (!indoors(parts[0]!) !== !indoors(parts[1]!)) return parts
  }
  return [e]
}

// The ceiling that covers a point, if it stands in one of the rooms. Two of
// them also hold a stair up from the street.
export function roomAt(x: number, y: number, z: number) {
  return (Object.keys(rooms) as (keyof typeof rooms)[]).find(id => {
    const r = rooms[id]
    return x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1 && y < r.bottom
      && y > r.bottom - (id === 'boilers' || id === 'westStair' ? 5.8 : 4.2)
  })
}

// The paving below a point, exactly there. Unlike a player, a wall must not
// rest on whatever stands beside it. It can stand on a deck, but one that
// starts on the street carries on below the deck.
export function groundBelow(x: number, y: number, z: number, foot = Infinity) {
  const floor = cells[Math.floor(z / scale + 32) * planSize + Math.floor(x / scale + 43)]?.floor
  let ground = floor ? topAt(floor, x, z) : river
  if (ground > y) ground = river
  for (const s of decks)
    if (s.top <= y && s.top > ground && s.top < foot + .3 && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) ground = s.top
  return ground
}

export const elevations = edges().flatMap(besideDrain).flatMap(cutAtDoors)
