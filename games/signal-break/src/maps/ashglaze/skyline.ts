import { footprint } from '../geometry.ts'
import { cellBehind, cells, cornerOf, misplaced } from './elevations.ts'
import { rooms } from './layout.ts'
import { corners, mx, mz, planSize, scale } from './plan.ts'
import type { Lot } from './town.ts'

type Kind = Lot['kind']

// A straight upper edge of the town, from left to right as seen from outside.
export interface Eave {
  kind: Kind
  top: number
  a: readonly [x: number, z: number]
  normal: readonly [x: number, z: number]
  length: number
  // Metres of the same building behind the edge.
  depth: number
  // The edges around each end. The turn is the tangent of half its angle:
  // positive at an outer corner and negative at an inner one.
  ends: [left: Joint, right: Joint]
}
export interface Joint {
  turn: number
  next: Eave | undefined
}

interface Mass { kind: Kind, top: number }

// Rooms are hollow, so the lots leave a gap there. Their ceilings close it.
function masses() {
  const grid: (Mass | undefined)[] = cells.map(cell => cell?.lot)
  for (const slab of Object.values(rooms)) {
    const mass: Mass = { kind: slab === rooms.kiln ? 'kiln' : 'house', top: slab.top }
    for (let z = Math.round(slab.z0 / scale) + 32; z < Math.round(slab.z1 / scale) + 32; z++) {
      for (let x = Math.round(slab.x0 / scale) + 43; x < Math.round(slab.x1 / scale) + 43; x++) {
        const at = z * planSize + x
        if (!grid[at]) grid[at] = mass
      }
    }
  }
  return grid
}

const grid = masses()
const same = (a: Mass | undefined, b: Mass | undefined) =>
  a === b || (!!a && !!b && Math.abs(a.top - b.top) < .35 && (a.kind === 'wall') === (b.kind === 'wall'))
const lower = (a: Mass | undefined, b: Mass) => !a || a.top < b.top - .3 || (a.kind === 'wall' && b.kind !== 'wall')

function massAt(x: number, z: number) {
  return grid[Math.floor(z / scale + 32) * planSize + Math.floor(x / scale + 43)]
}

function trace() {
  const out: Eave[] = []
  const add = (mass: Mass, a: readonly [number, number], normal: readonly [number, number], length: number) => out.push({
    kind: mass.kind, top: mass.top, a, normal, length, depth: 0,
    ends: [{ turn: 0, next: undefined }, { turn: 0, next: undefined }],
  })
  for (const vertical of [true, false]) {
    for (let line = 1; line < planSize; line++) {
      const at = (k: number, side: number) => vertical ? k * planSize + line - 1 + side : (line - 1 + side) * planSize + k
      let open: { mass: Mass, side: number, from: number } | undefined
      const close = (to: number) => {
        if (!open) return
        const { mass, side, from } = open
        open = undefined
        const point = (k: number): [number, number] => vertical ? [mx(line), mz(k)] : [mx(k), mz(line)]
        const normal: [number, number] = vertical ? [side, 0] : [0, side]
        const flip = vertical ? side > 0 : side < 0
        add(mass, point(flip ? to : from), normal, (to - from) * scale)
      }
      for (let k = 0; k < planSize; k++) {
        const near = grid[at(k, 0)]
        const far = grid[at(k, 1)]
        const wall = cornerOf.get(at(k, 0))
        const hidden = same(near, far) || (wall && wall === cornerOf.get(at(k, 1))) ||
          [-.1, .1].some(d => misplaced(...(vertical ? [line + d, k + .5] as const : [k + .5, line + d] as const)))
        const side = near && lower(far, near) ? 1 : -1
        const mass = hidden ? undefined : side > 0 ? near : far
        if (open && (!mass || open.side !== side || !same(open.mass, mass))) close(k)
        if (mass && !open) open = { mass, side, from: k }
      }
      close(planSize)
    }
  }
  for (const wall of corners) {
    const { x, z, limit } = wall.diagonal!
    const ends = footprint(wall).filter(([px, pz]) => Math.abs(px * x + pz * z - limit) < 1e-6)
    const along = ([px, pz]: readonly [number, number]) => px * z - pz * x
    const [a, b] = ends.sort((p, q) => along(p) - along(q)) as [[number, number], [number, number]]
    add(cellBehind(wall), a, [x, z], Math.hypot(b[0] - a[0], b[1] - a[1]))
  }

  for (const e of out) {
    const [nx, nz] = e.normal
    e.depth = 14
    // The grid only follows a slanted wall to within one square.
    const skin = nx && nz ? 2 * scale : scale / 2
    for (let u = skin; u < e.length - skin / 2; u += scale) {
      let d = skin
      while (d < e.depth && !lower(massAt(e.a[0] + nz * u - nx * d, e.a[1] - nx * u - nz * d), e)) d += scale
      e.depth = Math.min(e.depth, d - scale / 2)
    }
  }
  for (const e of out) {
    const x = e.a[0] + e.normal[1] * e.length
    const z = e.a[1] - e.normal[0] * e.length
    const next = out.find(o => o !== e && Math.hypot(o.a[0] - x, o.a[1] - z) < .02 && same(o, e))
    if (!next) continue
    const cross = e.normal[0] * next.normal[1] - e.normal[1] * next.normal[0]
    const dot = e.normal[0] * next.normal[0] + e.normal[1] * next.normal[1]
    const turn = Math.tan(Math.atan2(-cross, dot) / 2)
    e.ends[1] = { turn, next }
    next.ends[0] = { turn, next: e }
  }
  return out
}

export const eaves = trace()
