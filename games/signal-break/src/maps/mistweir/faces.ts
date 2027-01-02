import { belongs, holds, upright, type Face as Upright, type Mass } from '../faces.ts'
import { topAt } from '../geometry.ts'
import { blocks, slants, type Building } from './buildings.ts'
import { balcony, crossings, culverts, lintels, partitions, rooms, vault } from './layout.ts'
import { floors, plot } from './plan.ts'

export type Face = Upright<Building>

const slabs = Object.values(rooms)
export const masses: readonly Mass<Building>[] = [
  ...[...blocks, ...slants].map(({ solid, lot }) => ({ solid, building: lot.building })),
  ...[...slabs, ...lintels, ...crossings, ...partitions, ...culverts, ...balcony].map(solid => ({ solid,
    building: belongs(solid, blocks) })),
  ...floors.map(solid => ({ solid, building: undefined, ground: true })),
]

// The highest ground at a place that lies below a height.
export function groundAt(x: number, z: number, below: number) {
  let y = -3
  for (const s of floors) {
    if (!holds(s, x, z)) continue
    const top = topAt(s, x, z)
    if (top < below + .001 && top > y) y = top
  }
  for (const s of [...culverts, ...balcony]) if (s.top < below + .001 && s.top > y && holds(s, x, z)) y = s.top
  return y
}

const hall = plot('deck', vault.x0, vault.z0, vault.x1, vault.z1, vault.spring, vault.spring + vault.rise)

export function ceilingOver(x: number, z: number, above: number) {
  let y: number | undefined = holds(hall, x, z) && above < hall.bottom ? hall.bottom : undefined
  for (const s of [...slabs, ...crossings, ...culverts, ...balcony]) {
    if (s.bottom > above && s.bottom < (y ?? Infinity) && holds(s, x, z)) y = s.bottom
  }
  return y
}

export const faces = upright({ masses, lowest: -3, solidGround: -2.9, groundAt, ceilingOver })
