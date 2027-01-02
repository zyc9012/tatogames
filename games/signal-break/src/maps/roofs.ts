import { topAt, type Solid } from './geometry.ts'

// A jump with the legs drawn up reaches 1.2 m. What stands out of every floor
// beside it by more than this is no place for anybody, even by way of a crate.
const high = 1.75
const beside = .7

const corners = ({ x0, z0, x1, z1 }: Solid) => [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const
const heights = (s: Solid) => corners(s).map(([x, z]) => topAt(s, x, z))

// Close the roofs of a map to bodies, where they would lead out of it. Shots and
// grenades still pass over them.
export function shut(solids: readonly Solid[], floors: readonly Solid[]) {
  for (const s of solids) {
    if (s.open || (s.surface !== 'building' && s.surface !== 'deck')) continue
    const low = Math.min(...heights(s))
    if (!floors.some(f => f.x0 < s.x1 + beside && f.x1 > s.x0 - beside && f.z0 < s.z1 + beside && f.z1 > s.z0 - beside &&
      Math.max(...heights(f)) > low - high)) s.shut = true
  }
}
