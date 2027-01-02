import { belongs, holds, upright, type Face as Upright, type Mass } from '../faces.ts'
import { topAt, type Solid } from '../geometry.ts'
import { rocks, type Building } from './buildings.ts'
import { bridge, ceilings, galleries, lintels, partitions, roofs, terraces, walls } from './layout.ts'
import { above, bedrock, below, crust, divide, mx, mz, plot, yard } from './plan.ts'

export type Face = Upright<Building>

const loose = (solids: readonly Solid[]): Mass<Building>[] => solids.map(solid => ({ solid, building: belongs(solid, walls) }))
const earth = (solids: readonly Solid[]): Mass<Building>[] => solids.map(solid => ({ solid, building: undefined, ground: true }))
const deep = (s: Solid) => s.bottom < divide
// The lanes and the landing belong to the upper storey but are cut into the rock.
const sunk = above.floors.filter(s => s.bottom === bedrock)

const floors = [...above.floors, ...below.floors]
const decks = [...galleries, ...terraces, bridge]

// The highest ground at a place that lies below a height.
export function groundAt(x: number, z: number, under: number) {
  let y = bedrock
  for (const s of floors) {
    if (!holds(s, x, z)) continue
    const top = topAt(s, x, z)
    if (top < under + .001 && top > y) y = top
  }
  for (const s of decks) if (s.top < under + .001 && s.top > y && holds(s, x, z)) y = s.top
  return y
}

const covers = [...roofs, ...ceilings, ...galleries, bridge]
export function ceilingOver(px: number, pz: number, over: number) {
  // The middle of a room often lies right on the ridge between two slabs.
  const [x, z] = [px + .011, pz + .013]
  let y: number | undefined
  for (const s of covers) if (s.bottom > over && s.bottom < (y ?? Infinity) && holds(s, x, z)) y = s.bottom
  // Under the works the floor of the rooms above closes the mine.
  if (over < crust && crust < (y ?? Infinity) && above.floors.some(s => s.bottom === crust && holds(s, x, z))) y = crust
  return y
}

// Nobody gets there, but from the roof of the pithead one sees the walls of the
// ramp house and its passage that look west.
const outside = [plot('paving', 340, 205, 377.5, 337, bedrock, yard), plot('paving', 377.5, 205, 400, 292.5, bedrock, yard)]
const survey = {
  lowest: bedrock, solidGround: bedrock + .1, brink: crust, ceilingOver,
  groundAt: (x: number, z: number, under: number) =>
    under > yard - .001 && outside.some(s => holds(s, x, z)) ? yard : groundAt(x, z, under),
}
// One looks down into the mine through the well and the shaft.
const openings = [below.floors[0]!, ...below.floors.filter(s => holds(s, mx(418), mz(463)))]

// Each storey is surveyed by itself, or the rock would look like a floor
// around the buildings.
export const upper = upright<Building>({ ...survey, masses: [
  ...walls.map(({ solid, lot }) => ({ solid, building: lot.building })),
  ...loose([...lintels, ...partitions.filter(s => !deep(s)), ...terraces]), ...earth([...above.floors, ...openings, ...outside]),
] }).filter(f => !f.mass.ground || !deep(f.mass.solid))
export const lower = upright<Building>({ ...survey, masses: [
  ...rocks.map(({ solid }) => ({ solid, building: 'rock' as const })),
  ...[...ceilings.filter(s => s.bottom < crust), ...partitions.filter(deep)].map(solid => ({ solid, building: 'rock' as const })),
  ...earth([...below.floors, ...sunk]),
] })
