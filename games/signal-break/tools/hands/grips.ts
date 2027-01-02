import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import type { loadModel } from '../../test/model.ts'
import type { Digit } from './glove.ts'
import type { Grip } from './solver.ts'

type Place = readonly [x: number, y: number, z: number]

interface Plan {
  model: Parameters<typeof loadModel>[0]
  // The meshes that the hand must not enter.
  parts: readonly string[]
  left?: boolean
  // How the gear is held in front of the eye: pitch, yaw and roll in degrees.
  held: Place
  // Where the fingers point as one sees it, and how far the thumb turns from
  // above the hand towards the eye.
  ahead: Place
  roll: number
  // What the hand closes round, in the frame of the gear, and where this lies
  // in the frame of the hand, which has -Z along the fingers and +Y out of its back.
  centre: Place
  inHand: Place
  bends: readonly number[]
  // Places for finger pads, seen from the centre, and how much they count.
  pads: Partial<Record<Digit, readonly [place: Place, weight: number]>>
  touch?: Grip['touch']
  palm?: number
  loose: number
  soft?: number
  // The hold counts from the centre instead of the origin of the gear.
  fromCentre?: boolean
}

const grenade = { model: 'grenades.glb', held: [0, 100, -8], ahead: [-.5, .45, -.74], roll: 12 } as const
// A place on a round body.
const on = (radius: number, x: number, y: number, z: number): Place => new Vector3(x, y, z).setLength(radius).toArray()
const wrap = [6, 10, 28, 24, 20, 3, 34, 46, 26, 0, 42, 48, 28, -3, 48, 50, 30, -7, 52, 52, 30]

// The holds in src/render/hands/holds.ts that this solver has found.
export const grips: Record<string, Plan> = {
  he: {
    ...grenade, parts: ['he', 'heLever'], centre: [0, -2, 0], inHand: [-26, -51, -82], loose: 6,
    bends: [6, 10, 28, 22, 18, 3, 26, 44, 26, 0, 38, 46, 28, -3, 50, 54, 30, -7, 56, 56, 32],
    pads: { Thumb: [on(35.3, -.05, .36, .93), .35], Index: [[-22, 38, -14], .08], Middle: [[-42, 10, -8], .05] },
    touch: { Thumb: 1, Index: 1, Middle: 1, Ring: .8, Pinky: .5 },
  },
  flash: {
    ...grenade, parts: ['flash', 'flashLever'], centre: [0, 24, 0], inHand: [-12, -42.7, -82], loose: 7, bends: wrap,
    pads: { Thumb: [on(27, -.1, .3, .95), .2] },
  },
  smoke: {
    ...grenade, parts: ['smoke', 'smokeLever'], centre: [0, 22, 0], inHand: [-12, -48.7, -82], loose: 7, bends: wrap,
    pads: { Thumb: [on(33, -.1, .3, .95), .2] },
  },
  // The other hand at the ring of any of them.
  pin: {
    ...grenade, parts: ['flash', 'flashLever'], left: true, ahead: [.55, .45, -.7], roll: 20,
    centre: [-23.5, 66.4, 11.7], fromCentre: true, inHand: [44, -42, -118], loose: 12, soft: 1, touch: {}, palm: 0,
    bends: [-6, 20, 18, 14, 12, 4, 42, 46, 22, 0, 46, 48, 26, -2, 50, 50, 28, -6, 52, 50, 28],
    pads: { Index: [[-3.631, -2.519, 4.634], 1.2], Thumb: [[-1.764, 3.277, 10.543], 1.2] },
  },
}

// Turns what one sees into the frame of the gear.
export function planned({ left = false, held, ahead, roll, centre, inHand, bends, pads, touch, palm = 1, loose, soft = .7 }: Plan): Grip {
  const [pitch, yaw, tilt] = held.map(MathUtils.degToRad) as [number, number, number]
  const back = new Quaternion().setFromEuler(new Euler(pitch, yaw, tilt, 'ZXY')).invert()
  const along = new Vector3(...ahead).normalize(), up = new Vector3(0, 1, 0).addScaledVector(along, -along.y).normalize()
  const palmward = new Vector3().crossVectors(up, along).multiplyScalar(left ? -1 : 1).multiplyScalar(Math.cos(MathUtils.degToRad(roll)))
    .addScaledVector(up, -Math.sin(MathUtils.degToRad(roll)))
  const y = palmward.negate(), z = along.clone().negate(), x = new Vector3().crossVectors(y, z)
  const turn = back.clone().multiply(new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)))
  const middle = new Vector3(...centre), place = (seen: Place) => new Vector3(...seen).applyQuaternion(back).add(middle)
  return {
    left, turn, wrist: middle.clone().sub(new Vector3(...inHand).applyQuaternion(turn)), bends, palm, loose, soft,
    touch: touch ?? { Thumb: 1, Index: 1, Middle: 1, Ring: 1, Pinky: 1 },
    pads: Object.fromEntries(Object.entries(pads).map(([digit, [seen, weight]]) => [digit, [place(seen), weight]])),
  }
}
