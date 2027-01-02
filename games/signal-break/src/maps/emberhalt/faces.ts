import { trace } from '../../simulation/collision.ts'
import { Frame, type Fabric } from '../fabric.ts'
import { belongs, holds, upright, type Face as Upright, type Mass } from '../faces.ts'
import { topAt, type Solid } from '../geometry.ts'
import { blocks, slants, type Building } from './buildings.ts'
import { bridge, bridgeWall, bWindow, ceilings, copings, gateRoofs, parapets, roadWalls, solids, stairWall } from './layout.ts'
import { banks, kerbs, lake, offcuts, planSize, plot, scale, streets, waterline } from './plan.ts'

// Low walls are drawn like houses, but each kind has a coping of its own.
export type Place = Building | 'parapet' | 'bank' | 'kerb'
export type Face = Upright<Place>

const houses = [...blocks, ...slants]
// One looks across the lake at the walls that stand in it, and from both ends
// of the road along those at the edge of the plan.
const water = [...lake, { x0: planSize, z0: 0, x1: planSize + 30, z1: planSize }]
  .map(({ x0, z0, x1, z1 }) => plot('paving', x0, z0, x1, z1, -3, waterline))
const loose = (solids: readonly Solid[]): Mass<Place>[] => solids.map(solid => ({ solid, building: belongs(solid, houses) }))
const as = (building: Place, solids: readonly Solid[]): Mass<Place>[] => solids.map(solid => ({ solid, building }))

export const masses: readonly Mass<Place>[] = [
  ...houses.map(({ solid, lot }) => ({ solid, building: lot.building })),
  ...loose([...Object.values(ceilings), gateRoofs.b, gateRoofs.long, bWindow.sill, bWindow.lintel]),
  ...as('link', [bridgeWall]), ...as('parapet', parapets),
  ...as('bank', [...banks, ...roadWalls, stairWall, ...offcuts.filter(s => s.surface === 'wall')]),
  ...as('kerb', [...kerbs, ...copings]),
  ...[...streets, ...water].map(solid => ({ solid, building: undefined, ground: true })),
]

// The highest ground at a place that lies below a height.
export function groundAt(x: number, z: number, below: number) {
  let y = -3
  for (const s of [...streets, ...water]) {
    if (!holds(s, x, z)) continue
    const top = topAt(s, x, z)
    if (top < below + .001 && top > y) y = top
  }
  return bridge.top < below + .001 && bridge.top > y && holds(bridge, x, z) ? bridge.top : y
}

const covers = [...Object.values(ceilings), ...Object.values(gateRoofs), bridge, bWindow.lintel]
export function ceilingOver(x: number, z: number, above: number) {
  let y: number | undefined
  for (const s of covers) if (s.bottom > above && s.bottom < (y ?? Infinity) && holds(s, x, z)) y = s.bottom
  return y
}

export const faces = upright<Place>({ masses, lowest: -3, solidGround: -2.9, groundAt, ceilingOver })

// Fronts step in and out by a few plan units. This is how far the house wall
// nearest to a place lies in front of it, along the way the wall looks.
export function wallNear(x: number, y: number, z: number, [nx, nz]: readonly [number, number]) {
  const hit = trace(solids, { x: x + nx, y, z: z + nz }, { x: -nx, y: 0, z: -nz }, 0, 2)
  return hit?.solid.surface === 'building' ? 1 - hit.distance : undefined
}

// A frame on that wall for something that hangs there. The wall has to be flat
// behind all of it: at every given height and as far as `half` to both sides.
export function onWall(fabric: Fabric, x: number, z: number, normal: readonly [number, number], heights: readonly number[], half = .1) {
  const [nx, nz] = normal
  const outs = heights.flatMap(y => [-half, 0, half].map(s => wallNear(x + nz * s, y, z - nx * s, normal)))
  const out = outs[0]
  if (out === undefined || outs.some(v => v === undefined || Math.abs(v - out) > .01)) {
    throw new Error(`No flat wall at ${(x / scale).toFixed(1)}, ${(z / scale).toFixed(1)}`)
  }
  return new Frame(fabric, x + nx * out, z + nz * out, normal)
}
