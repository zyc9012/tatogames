import { footprint, type Solid } from '../geometry.ts'
import { fill, type Plot } from '../survey.ts'
import { m, offcuts, plot, taken } from './plan.ts'

export type Building = 'annex' | 'signals' | 'yardWall' | 'stores' | 'depot' | 'bay' | 'link' | 'hall' | 'boathouse' | 'lakehouse' |
  'sorting' | 'freight' | 'parcels' | 'luggage' | 'inn' | 'coalWest' | 'coalEast' | 'passage' | 'range' | 'lodging' | 'bulge' | 'corner' |
  'tower' | 'clock' | 'midHouse' | 'crescent' | 'warehouse' | 'shed' | 'works' | 'southHouse' | 'lodge' | 'terrace' | 'brewery'

export interface Lot extends Plot {
  building: Building
  // Where its walls end, and a roof starts if it has one.
  top: number
}

// First match wins. Nobody can look or throw over anything as tall as this,
// so the houses only have to keep clear of the streets.
const lots: Lot[] = []

function lot(building: Building, x0: number, z0: number, x1: number, z1: number, top: number) {
  lots.push({ building, x0, z0, x1, z1, top })
}

// Around the yard of the signal box.
lot('signals', 103, 0, 199, 91, 10)
lot('yardWall', 190, 91, 209, 204, 8.4)
lot('sorting', 190, 199, 249, 331, 10)
lot('parcels', 45, 247, 212, 310, 9.2)
lot('luggage', 45, 310, 249, 389, 9)
lot('annex', 0, 0, 103, 247, 9)

// North of the goods yard, and the waiting hall on the platform.
lot('stores', 199, 0, 243, 86, 9.2)
lot('depot', 243, 0, 368, 111, 8.8)
lot('bay', 368, 0, 428, 157, 9.6)
lot('link', 428, 0, 469, 117, 8.4)
lot('hall', 463, 0, 592, 76, 11.2)
lot('boathouse', 695, 0, 768, 25, 4.6)
lot('lakehouse', 700, 76, 768, 248, 8.8)

// Between the tunnels, the coal yard and mid.
lot('freight', 249, 199, 333, 287, 9.4)
lot('inn', 249, 287, 334, 426, 9.6)
lot('coalWest', 69, 378, 126, 445, 9.6)
lot('passage', 126, 378, 152, 430, 7.8)
lot('coalEast', 152, 378, 208, 463, 9.6)
// Those around the goods platform stand on higher ground.
lot('corner', 260, 520, 333, 658, 11.6)
lot('bulge', 184, 547, 224, 593, 10)
lot('lodging', 202, 378, 311, 593, 11)
lot('brewery', 0, 560, 112, 768, 11.2)
lot('range', 0, 247, 112, 768, 8.6)

// Mid, the clock and everything between it and the embankment.
lot('tower', 378, 503, 422, 547, 23.4)
lot('clock', 358, 503, 441, 630, 10.4)
lot('crescent', 368, 196, 469, 291, 10)
lot('midHouse', 401, 323, 508, 468, 9.8)
lot('warehouse', 504, 204, 631, 351, 10.4)
lot('shed', 502, 419, 559, 506, 8.7)
lot('southHouse', 488, 617, 556, 768, 9.4)
lot('works', 553, 419, 635, 768, 9.6)
lot('lodge', 455, 725, 501, 768, 8)
lot('terrace', 635, 503, 768, 768, 6.2)

export const eaves = (building: Building) => lots.find(l => l.building === building)!.top

export interface Block {
  solid: Solid
  lot: Lot
}

export const blocks: Block[] = fill(lots, taken)
  .map(({ lot, x0, z0, x1, z1 }) => ({ lot, solid: plot('building', x0, z0, x1, z1, -3, lot.top) }))

// The house beside a slanted edge fills the corner that it leaves.
export const slants: Block[] = offcuts.filter(s => s.surface === 'building').map(solid => {
  const outline = footprint(solid)
  const x = outline.reduce((n, p) => n + p[0], 0) / outline.length
  const z = outline.reduce((n, p) => n + p[1], 0) / outline.length
  const lot = lots.find(l => x > m(l.x0) && x < m(l.x1) && z > m(l.z0) && z < m(l.z1))
  if (!lot) throw new Error(`No house at ${x.toFixed(1)}, ${z.toFixed(1)}`)
  return { lot, solid: { ...solid, top: lot.top } }
})

// A gable over a rectangle of the plan, with its ridge along one axis and its
// rise for each metre that it runs in from the eaves.
export interface Gable extends Plot {
  building: Building
  ridge: 'x' | 'z'
  pitch: number
  eaves: number
}

const gable = (building: Building, x0: number, z0: number, x1: number, z1: number, ridge: 'x' | 'z', pitch: number): Gable => ({
  building, x0, z0, x1, z1, ridge, pitch, eaves: eaves(building),
})

export const gables: readonly Gable[] = [
  gable('signals', 103, 0, 195, 58, 'x', .62), gable('stores', 199, 0, 243, 86, 'z', .8), gable('depot', 243, 0, 368, 111, 'x', .55),
  gable('bay', 368, 0, 428, 144, 'z', .75), gable('hall', 463, 0, 592, 76, 'x', .72), gable('boathouse', 701, 0, 768, 25, 'x', .8),
  gable('lakehouse', 700, 76, 768, 160, 'x', .6), gable('lakehouse', 727, 160, 768, 248, 'z', .8),
  gable('sorting', 190, 204, 249, 331, 'z', .66), gable('freight', 249, 204, 319, 287, 'x', .62),
  gable('luggage', 45, 310, 249, 378, 'x', .56), gable('inn', 249, 287, 333, 426, 'z', .6),
  gable('coalWest', 69, 378, 126, 430, 'z', .74), gable('coalEast', 152, 378, 208, 430, 'z', .74),
  gable('corner', 260, 520, 333, 658, 'z', .66), gable('clock', 358, 513, 441, 630, 'z', .64),
  gable('crescent', 379, 215, 463, 277, 'x', .62), gable('midHouse', 401, 326, 504, 468, 'z', .5),
  gable('warehouse', 510, 210, 628, 342, 'z', .6), gable('shed', 504, 419, 559, 506, 'z', .74),
  gable('works', 559, 519, 635, 768, 'z', .62), gable('southHouse', 501, 623, 553, 768, 'z', .7),
]

// What stands out above everybody's head: the cabin of the signal box and the
// tank of the water tower on its base.
export const cabin = plot('building', 108, 58, 160, 68, 5.15, 8.3)
export const tank = { base: plot('building', 156, 392, 188, 424, 9.6, 12.9), iron: plot('building', 151, 387, 193, 429, 12.9, 15.9) }

// Both slopes as solids, so that shots stop at the slates.
export const slopes: Solid[] = gables.flatMap(({ x0, z0, x1, z1, ridge, pitch, eaves }) => {
  const long = ridge === 'x', middle = long ? (z0 + z1) / 2 : (x0 + x1) / 2
  const rise = m(long ? z1 - z0 : x1 - x0) / 2 * pitch
  return [-1, 1].map(side => {
    const s = long ? plot('building', x0, side < 0 ? z0 : middle, x1, side < 0 ? middle : z1, eaves, side < 0 ? eaves : eaves + rise) :
      plot('building', side < 0 ? x0 : middle, z0, side < 0 ? middle : x1, z1, eaves, side < 0 ? eaves : eaves + rise)
    return { ...s, [long ? 'dz' : 'dx']: -side * pitch }
  })
})
