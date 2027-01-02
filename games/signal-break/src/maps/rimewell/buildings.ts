import { footprint, inside, type Solid } from '../geometry.ts'
import { fill, type Plot } from '../survey.ts'
import { above, bedrock, below, crust, head, mx, mz, plot, shaft, type Storey } from './plan.ts'

export type Building = 'works' | 'pithead' | 'wing' | 'house' | 'passage' | 'porch' | 'shed' | 'bay' | 'shelter' | 'pump' | 'rock'

export interface Lot extends Plot {
  building: Building
  top: number
}

// Everything between the floors of a building is wall. The first match wins.
const lots: Lot[] = []
function lot(building: Building, x0: number, z0: number, x1: number, z1: number, top: number) {
  lots.push({ building, x0: 2 * x0, z0: 2 * z0, x1: 2 * x1, z1: 2 * z1, top })
}

lot('works', 397, 335, 480, 474, 8.3)
lot('pithead', 315.5, 392.5, 339.5, 437, 5.6)
lot('pithead', 339.5, 337, 397, 459.5, 5.6)
lot('wing', 480, 337, 502, 396.5, 6.3)
lot('wing', 502, 338, 521, 396.5, 6.3)
lot('house', 400, 231.5, 477, 335, 5)
lot('house', 419.5, 209, 456.5, 231.5, 4)
lot('passage', 377.5, 292.5, 400, 337, 3.2)
lot('passage', 477, 292.5, 502, 337, 3.2)
lot('porch', 421, 474, 462, 502, 3.4)
lot('shed', 529.5, 481, 598.5, 563, 6)
lot('bay', 509.5, 494, 529.5, 536, 3.7)
lot('shelter', 501.5, 536, 529.5, 563, 2.9)
lot('shelter', 501.5, 563, 543, 575.5, 2.9)
lot('pump', 563, 405.5, 585, 433.5, 5.2)
// The south-west corner of the hall stands behind the silo.
lot('works', 396, 456, 397, 475, 8.3)

const rock: Lot = { building: 'rock', x0: 2 * 44, z0: 2 * 205, x1: 2 * 752, z1: 2 * 582, top: crust }

export interface Block {
  solid: Solid
  lot: Lot
}

function build(lots: readonly Lot[], taken: readonly Plot[], bottom: number): Block[] {
  return fill(lots, taken).map(({ lot, x0, z0, x1, z1 }) => ({
    lot, solid: plot('building', x0 / 2, z0 / 2, x1 / 2, z1 / 2, bottom, lot.top),
  }))
}

// Beside a slanted edge lies either another floor or more of the wall.
function slants(lots: readonly Lot[], { offcuts, floors }: Storey, bottom: number): Block[] {
  return offcuts.flatMap(solid => {
    const outline = footprint(solid)
    const x = outline.reduce((n, p) => n + p[0], 0) / outline.length
    const z = outline.reduce((n, p) => n + p[1], 0) / outline.length
    if (floors.some(s => inside(footprint(s).reverse(), { x, y: 0, z }))) return []
    const lot = lots.find(l => x > mx(l.x0 / 2) && x < mx(l.x1 / 2) && z > mz(l.z0 / 2) && z < mz(l.z1 / 2))
    return lot ? [{ lot, solid: { ...solid, surface: 'building', bottom, top: lot.top, dx: 0, dz: 0 } }] : []
  })
}

const halves = ({ x0, z0, x1, z1 }: Plot): Plot => ({ x0: 2 * x0, z0: 2 * z0, x1: 2 * x1, z1: 2 * z1 })
// Floors of the upper storey that are cut into the rock.
const sunk = above.plots.filter((_, i) => above.floors[i]!.bottom === bedrock)

export const blocks = [...build(lots, [...above.plots, halves(shaft), halves(head)], crust), ...slants(lots, above, crust)]
export const rocks = [...build([rock], [...below.plots, ...sunk], bedrock), ...slants([rock], below, bedrock)]
