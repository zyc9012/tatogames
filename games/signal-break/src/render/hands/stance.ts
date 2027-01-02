import { MathUtils, Vector3 } from 'three'
import type { WeaponName } from '../../simulation/firearm.ts'

// Hands and gear are seen through a longer lens than the world: 60 degrees from
// side to side in a 4:3 picture, as in CS2. A wide one would stretch whatever
// comes towards the eye, above all the arms. Returns degrees from top to bottom.
export function lensAt(aspect: number) {
  return 2 * MathUtils.RAD2DEG * Math.atan(Math.tan(Math.PI / 6) / Math.min(4 / 3, aspect))
}

// Where each gun is held: metres from the eye to the right, up and back, then
// radians of pitch, yaw and roll.
export const stances: Record<WeaponName, readonly [number, number, number, number, number, number]> = {
  USP: [.122, -.092, -.455, -.012, .05, -.03],
  'Desert Eagle': [.122, -.090, -.465, -.012, .05, -.03],
  'AK-47': [.155, -.074, -.401, -.019, -.004, -.039],
  M4A4: [.158, -.084, -.418, -.019, -.004, -.039],
  AWP: [.148, -.104, -.418, -.019, -.004, -.039],
}

// The elbows stay out of sight below the picture.
export const elbows = { right: new Vector3(.24, -.42, -.10), left: new Vector3(.03, -.34, -.43) }
