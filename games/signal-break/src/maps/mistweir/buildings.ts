import { footprint, inside, type Solid } from '../geometry.ts'
import { fill, type Plot } from '../survey.ts'
import { floors, mx, mz, offcuts, plot, plots } from './plan.ts'

export type Building = 'dormitory' | 'kitchen' | 'lobby' | 'quarters' | 'outlets' | 'control' | 'watch' | 'stairwell' | 'workshop' |
  'canteen' | 'office' | 'portal' | 'pier' | 'annex' | 'powerhouse' | 'dam' | 'terrace'

export interface Lot extends Plot {
  building: Building
  top: number
}

// First match wins. Every storey below has its ceiling in layout.ts.
const lots: Lot[] = []

function lot(building: Building, x0: number, z0: number, x1: number, z1: number, top: number) {
  lots.push({ building, x0, z0, x1, z1, top })
}

// Around the repair yard.
lot('pier', 252, 134, 264, 150, 8.7)
lot('dormitory', 120, 8, 366, 77, 7.4)
lot('dormitory', 251, 73, 321, 94, 6.6)
lot('kitchen', 306, 92, 418, 145, 6.6)
lot('canteen', 56, 262, 253, 374, 5.9)
lot('stairwell', 312, 190, 377, 320, 6.6)
lot('workshop', 181, 188, 312, 299, 7.6)
lot('watch', 246, 298, 343, 464, 6.5)

// Between the yard and the alley on the attackers' side.
lot('lobby', 464, 6, 540, 82, 6.6)
lot('lobby', 536, 6, 712, 68, 5.7)
lot('quarters', 360, 24, 468, 80, 7.8)
lot('quarters', 412, 52, 618, 278, 8.6)
lot('outlets', 650, 119, 791, 419, 9.6)

// Around mid and A.
lot('control', 442, 374, 684, 528, 8.6)
lot('control', 330, 374, 416, 490, 7.8)
lot('office', 255, 454, 402, 674, 9.4)
lot('portal', 112, 540, 210, 660, 6.6)

// The powerhouse stands above its annex.
lot('powerhouse', 598, 600, 624, 678, 11.4)
lot('powerhouse', 588, 640, 624, 678, 11.4)
lot('powerhouse', 620, 605, 754, 612, 11.4)
lot('powerhouse', 612, 696, 808, 718, 11.4)
lot('powerhouse', 784, 602, 808, 718, 11.4)
lot('annex', 736, 470, 832, 494, 7)
lot('annex', 736, 470, 754, 612, 7)
lot('annex', 578, 566, 754, 612, 7)
lot('annex', 776, 516, 804, 604, 8.2)
lot('annex', 546, 658, 618, 718, 8.2)

// The foot of the dam behind the attackers' dock.
lot('dam', 850, 60, 884, 520, 7.2)

// Retaining walls hold back the hillside everywhere else.
lot('terrace', 40, 0, 136, 100, 7.4)
lot('terrace', 226, 700, 560, 776, 6.2)
const rest: Lot = { building: 'terrace', x0: -8, z0: 0, x1: 884, z1: 776, top: 5.6 }

export interface Block {
  solid: Solid
  lot: Lot
}

// The generators stand on the squares that are left in the floor of the hall.
const machines: readonly Plot[] = [646, 684, 722].map((x, i) => ({ x0: x, z0: 651, x1: x + (i ? 13 : 12), z1: 665 }))
export const blocks: Block[] = fill([...lots, rest], [...plots, ...machines])
  .map(({ lot, x0, z0, x1, z1 }) => ({ lot, solid: plot('building', x0, z0, x1, z1, -3, lot.top) }))

// Beside a slanted edge lies either another floor or a wall. That is as tall
// as the building it belongs to.
export const slants: Block[] = offcuts.flatMap(solid => {
  const outline = footprint(solid)
  const x = outline.reduce((n, p) => n + p[0], 0) / outline.length
  const z = outline.reduce((n, p) => n + p[1], 0) / outline.length
  const covered = [[x, z] as const, ...outline.map(([a, b]) => [x + .8 * (a - x), z + .8 * (b - z)] as const)]
    .filter(([a, b]) => floors.some(s => inside(footprint(s).reverse(), { x: a, y: 0, z: b }))).length
  if (covered === outline.length + 1) return []
  if (covered) throw new Error(`Half a wall at ${solid.x0}, ${solid.z0}`)
  const lot = [...lots, rest].find(l => x > mx(l.x0) && x < mx(l.x1) && z > mz(l.z0) && z < mz(l.z1))!
  return [{ lot, solid: { ...solid, surface: 'building', top: lot.top, dx: 0, dz: 0 } }]
})
