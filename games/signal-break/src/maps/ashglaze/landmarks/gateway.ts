import { Matrix4, Quaternion, Vector3 } from 'three'
import { Frame } from '../../fabric.ts'
import { timber } from '../finishes.ts'
import type { Kit } from '../kit.ts'
import { mx, mz } from '../plan.ts'
import { sweep } from './sweep.ts'

const granite = 0xd9dbd6
const slate = 0x7f8d90
const pale = 0xa9b2b2

// The gate of the wharf, across the only level way into the town. Its beams
// leave room for a jump below them.
export function gateway(kit: Kit) {
  const { fabric, skins } = kit
  const [x, z] = [mx(105.6), mz(563.5)]
  const [front, back] = [new Frame(fabric, x, z, [-1, 0]), new Frame(fabric, x, z, [1, 0])]
  const inner = 1.52
  const outer = 1.98

  // Granite posts stand against the ends of the walls.
  for (const side of [-1, 1]) {
    const u = side * 1.72
    front.box(skins.stone, u, 2.62, 0, .3, 5.24, .34, { tint: granite })
    front.box(skins.stone, u, .42, 0, .4, .84, .44, { tint: granite })
    // Drum stones brace both faces.
    for (const f of [front, back]) {
      const place = new Matrix4().compose(f.at(side * 1.8 * (f === front ? 1 : -1), 1.18, .16),
        new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), f.out), new Vector3(1, 1, 1))
      fabric.lathe(skins.stone, place, [[.34, -.05], [.34, .03], [.3, .055], [.3, .055], [.27, .035], [.12, .035], [.12, .035], [.09, .06],
        [0, .06]], 20, { tint: 0xe6e7e2 })
    }
  }

  // Beams, a panel of waves and the painted timbers above it.
  const span = 2 * outer
  front.box(skins.stone, 0, 3.1, 0, span + .1, .34, .36, { tint: granite })
  front.box(skins.stone, 0, 4.06, 0, span + .1, .26, .356, { tint: granite })
  for (const side of [-1, 1]) front.box(skins.stone, side * .98, 3.6, 0, .14, .7, .3, { tint: granite, step: .2 })
  for (const f of [front, back]) {
    f.sheet(skins.mural, -.9, 3.3, .9, 3.9, .1, { picture: [.31, .127, .69, .245], grain: 14 })
    for (const u of [-1.32, 1.32]) f.sheet(skins.mural, u - .24, 3.32, u + .24, 3.88, .09, { picture: [.05, .003, .2, .12], grain: 14 })
    for (const [u, w] of [[0, 1.86], [-1.32, .54], [1.32, .54]] as const) {
      for (const y of [3.3, 3.9]) f.box(skins.stone, u, y, .11, w, .05, .05, { tint: 0xe6e7e2, cast: false })
    }
  }
  for (const side of [-1, 1]) {
    front.box(skins.plank, side * .92, 4.74, 0, .2, 1.14, .22, { tint: timber })
    front.box(skins.plank, side * 1.72, 4.4, 0, .2, .5, .22, { tint: timber })
  }
  front.box(skins.plank, 0, 4.42, 0, 1.7, .22, .2, { tint: timber })
  front.box(skins.plank, 0, 5.1, 0, 2.3, .22, .24, { tint: timber })
  for (const f of [front, back]) {
    f.sheet(skins.mural, -.8, 4.55, .8, 4.97, .06, { picture: [.02, .0765, .52, .119], grain: 14 })
    for (const u of [-.75, -.25, .25, .75]) {
      f.box(skins.plank, u, 5.26, .14, .13, .12, .3, { tint: timber })
      f.box(skins.plank, u, 5.37, .16, .3, .09, .12, { tint: timber })
    }
  }

  // Three roofs, the middle one highest.
  const roof = { tint: slate, trim: pale, glazed: true }
  const middle = front.at(0, 0, 0)
  sweep(fabric, skins, middle.x, middle.z, front.yaw,
    { outer: [1.62, .86], ridge: 1.02, eaves: 5.44, rise: .62, lift: .34, overhang: .66, ...roof })
  for (const side of [-1, 1]) {
    const p = front.at(side * 1.66, 0, 0)
    sweep(fabric, skins, p.x, p.z, front.yaw,
      { outer: [.66, .74], ridge: .24, eaves: 4.72, rise: .46, lift: .24, overhang: .56, ...roof })
  }
  for (const side of [-1, 1]) kit.arm(front, side * inner * .7, 4.08, .52, 2.4, .2, .178)
}
