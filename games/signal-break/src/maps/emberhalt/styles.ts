import { bridge } from './layout.ts'
import { scale } from './plan.ts'
import { green, type Finish } from './finishes.ts'

// How a district dresses its houses. The base stays pale up to a height above
// the ground, so that soldiers stand out against it.
export interface Style {
  brick: Finish
  base: Finish
  height: number
  // How high the windows begin, and the paint of their frames.
  sill: number
  frame: number
  // Arches of dressed stone, or of the brick itself.
  ring: Finish
  ringTint?: number
}

const frame = 0xe3dac2
export const styles = {
  signals: { brick: 'buff', base: 'lime', height: 2.05, sill: 3.1, frame: green, ring: 'buff', ringTint: 0xf2e8d8 },
  coal: { brick: 'buff', base: 'lime', height: 1.95, sill: 3.1, frame: 0x4a5450, ring: 'buff', ringTint: 0xf2e8d8 },
  embankment: { brick: 'soot', base: 'lime', height: 1.95, sill: 3.1, frame: 0x39433f, ring: 'soot', ringTint: 0xfff4ec },
  platform: { brick: 'red', base: 'glazed', height: 2.15, sill: 3.15, frame: 0x4f665b, ring: 'stone' },
  goods: { brick: 'red', base: 'lime', height: 2.05, sill: 3.1, frame: 0x4f665b, ring: 'stone' },
  // Boards on a stone foot, for the house of the boats.
  boats: { brick: 'painted', base: 'ashlar', height: 1.25, sill: 2, frame: 0xe3dac2, ring: 'stone' },
  station: { brick: 'red', base: 'ashlar', height: 2.9, sill: 3.55, frame, ring: 'stone' },
} satisfies Record<string, Style>

// The district of a place in front of a wall, in plan units.
export function styleAt(px: number, pz: number, y: number): Style {
  const x = px / scale, z = pz / scale
  if (x > 694 && z < 30) return styles.boats
  if (x < 199 && z < 300) return styles.signals
  if (x < 226 && z < 634) return styles.coal
  if (x < 368 && z < 288) return styles.goods
  if (x < 462 && z < 217) return styles.goods
  if (x > 462 && z < 226 && (y > bridge.bottom || z < 200 && x > 510)) return styles.platform
  if (x > 503 && z > 200) return styles.embankment
  return styles.station
}
