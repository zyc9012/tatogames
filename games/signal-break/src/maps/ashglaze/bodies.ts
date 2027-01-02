import { drum, legs, partsOf, slab, spotOf, stand, type Box, type Spot } from '../bodies.ts'
import { choices } from '../choices.ts'
import type { Solid } from '../geometry.ts'
import type { Prop, PropKind } from './layout.ts'

// Players and bullets meet what is drawn, not the outline on the map: a shot
// passes under a cart and between the shelves of a rack. The dressing takes
// every dimension that varies from here too.
//
// Steps would let a player climb onto the roofs. A jump lifts the feet by
// .925 m, so a prop that stands higher has no ledge below this height.
const reach = .93

// Columns that end at different heights stand on what they have in common.
interface Terrace {
  levels: readonly (readonly number[])[]
  each: number
}

function terrace(s: Spot, { levels, each }: Terrace, inset = 0) {
  const low = Math.min(...levels.flat())
  const [x0, x1, , , z0, z1] = slab(s, 0, 0, inset)
  const [w, d] = [(x1 - x0) / levels.length, (z1 - z0) / levels[0]!.length]
  const out: Box[] = [[x0, x1, 0, low * each, z0, z1]]
  for (const [i, row] of levels.entries()) {
    for (let from = 0, to = 0; from < row.length; from = to) {
      while (to < row.length && row[to] === row[from]) to++
      if (row[from]! > low) out.push([x0 + i * w, x0 + (i + 1) * w, low * each, row[from]! * each, z0 + from * d, z0 + to * d])
    }
  }
  return out
}

// How many fireclay boxes stand in each column. The rim ends at various heights,
// but never so low that one could climb the stack.
export function stack({ x, z, w, h, d }: Spot): Terrace {
  const { between } = choices(x, z)
  const most = Math.max(1, Math.round(h / .15))
  const least = Math.min(most, Math.ceil(reach * most / h))
  const [across, deep] = [Math.max(1, Math.round(w / .4)), Math.max(1, Math.round(d / .4))]
  const levels = Array.from({ length: across }, (_, i) => Array.from({ length: deep }, (_, j) => {
    const rim = i === 0 || j === 0 || i === across - 1 || j === deep - 1
    return Math.max(least, most - (rim ? Math.floor(between(0, 2.4)) : 0))
  }))
  return { levels, each: h / most }
}

// How many bags lie at each place of a heap. The top layer has gaps unless
// they would be steps.
export function heap({ x, z, w, h, d }: Spot): Terrace {
  const { chance } = choices(x, z)
  const layers = Math.max(1, Math.round(h / .2))
  const gap = h > reach && h * (layers - 1) / layers < reach ? 0 : .22
  const levels = Array.from({ length: Math.max(1, Math.round(w / .62)) }, () =>
    Array.from({ length: Math.max(1, Math.round(d / .62)) }, () => chance(gap) ? layers - 1 : layers))
  return { levels, each: h / layers }
}

// Logs lie in the hollows between the ones below.
export const logSize = .078
export function pile({ h }: Spot) {
  const rows = Math.floor(h / (logSize * 1.78))
  return { rows, top: logSize * (2 + 1.78 * (rows - 1)) }
}

// The cart: a tub on four wheels. Its load is given by how far across and out
// each crate stands, its size and its turn, and a row of jars.
export const tub = { floor: .78, rim: .96, inset: .1, wheel: .33 }
export function load({ w, h }: Spot) {
  const room = h - tub.floor
  return {
    crates: [[-.27 * w, -.25, 1.3, room - .01, 1.25, .03], [.13 * w, .1, 1.15, room * .72, 1.35, -.04],
      [-.27 * w, .72, 1.1, room * .5, .55, 0]] as const,
    jars: { across: .36 * w, places: [-.5, 0, .5], radius: .24, height: room * .82 },
  }
}

// The shelves of a drying rack, by the height of their boards.
export function shelves({ h }: Spot) {
  return [0, 1, 2, 3, 4].map(k => .16 + k * (h - .3) / 4)
}

const bodies: Partial<Record<PropKind, (s: Spot) => readonly (Box | Solid)[]>> = {
  piece: () => [], tree: () => [],
  vat: s => drum(s, s.w * .56, 0, s.h),
  // Round boxes touch the outline only at their rims.
  saggars: s => terrace(s, stack(s), .04),
  sacks: s => terrace(s, heap(s)),
  logs: s => [slab(s, 0, pile(s).top, logSize / 2)],
  // Loose bricks lie on top.
  bricks: s => [slab(s, 0, s.h - .06)],
  // The soil lies below the rim.
  planter: s => [slab(s, 0, s.h - .04)],
  column: s => [slab(s, 0, s.h, .03)],
  bed: s => [slab(s, 0, .54, .03)],
  table: s => [slab(s, s.h - .17, s.h), ...legs(s.w - .07, s.d - .07, s.h - .17, .09)],
  // The legs stand in from the ends of the longer side.
  bench: s => [slab(s, s.h - .07, s.h), ...legs(s.w - (s.w > s.d ? .32 : .08), s.d - (s.w > s.d ? .08 : .32), s.h - .07, .08)],
  rack: s => [...shelves(s).map((y, k) => slab(s, y - .05, y + (k < 4 ? .06 : .02), .03)), ...legs(s.w, s.d, s.h, .09)],
  stove: s => [slab(s, 0, s.h), [s.w / 2 - .51, s.w / 2 - .01, s.h, 3, .01 - s.d / 2, .53 - s.d / 2]],
  well: s => drum(s, .41, 0, .74),
  cart(s) {
    const { crates, jars } = load(s)
    const wheels = [-1, 1].flatMap(side => [-.27, .27].map((u): Box => {
      const out = side * (s.d / 2 - .4)
      return [u * s.w - .29, u * s.w + .29, 0, 2 * tub.wheel, out - .04, out + .04]
    }))
    return [
      slab(s, tub.floor - .1, tub.rim, tub.inset), ...wheels,
      ...crates.map(([u, o, wide, high, deep]): Box => [u - wide / 2, u + wide / 2, tub.rim, tub.floor + high, o - deep / 2, o + deep / 2]),
      ...jars.places.flatMap(out => drum({ ...s, x: s.x + jars.across, z: s.z + out }, jars.radius, tub.rim, tub.floor + jars.height)),
    ]
  },
}

export function bodyOf({ kind, solid, models: standing = [] }: Prop): Solid[] {
  const s = spotOf(solid)
  return [...partsOf(solid, s, bodies[kind]?.(s)), ...standing.flatMap(stand)]
}
