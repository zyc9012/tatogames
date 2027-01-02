import { Frame } from '../../fabric.ts'
import { darkTimber } from '../finishes.ts'
import { door, moonWindow } from '../joinery.ts'
import type { Kit } from '../kit.ts'
import { mx, mz } from '../plan.ts'
import { sweep } from './sweep.ts'

// The hall of the clan stands where the ways to A and B part. It keeps quiet:
// rubbed grey brick, dark timber and one plain roof. Only its round windows
// tell it apart from the houses around it.
export function clan(kit: Kit) {
  const { fabric, skins } = kit
  const west = new Frame(fabric, mx(348), mz(406), [-1, 0])
  const south = new Frame(fabric, mx(348), mz(478), [0, 1])
  const north = new Frame(fabric, mx(366), mz(406), [0, -1])

  door(west, skins, 9.05, 1.24, { width: 1.75, height: 2.55, tint: darkTimber })
  for (const u of [2.2, 5.15]) moonWindow(west, skins, u, 3.75, .66)
  moonWindow(south, skins, 2.9, 3.85, .62)
  moonWindow(north, skins, 1.4, 3.75, .56)

  // Without a lamp its lee side would be the darkest corner on the way to B.
  for (const [f, u] of [[west, 7.3], [west, 10.8], [north, 2.35]] as const) {
    const p = f.at(u, 0, .5)
    kit.lantern(p.x, 4.1, p.z, 5.91, 3, .17, 0xb08a4c)
  }

  // Courses of brick step out below the eaves. They cross at the corners, so
  // those on the long side lie a little lower.
  for (const [f, length, y] of [[west, 11.25, 5.975], [south, 5, 5.98], [north, 2.81, 5.98]] as const) {
    for (const [i, out] of [.15, .1, .05].entries())
      f.box(skins.paver, length / 2, y - i * .075, out / 2, length + 2 * out, .07, out + .04, { tint: 0xc9cdcb, cast: false })
  }
  // All four slopes are equally steep, so that they meet the top of the wall.
  const [along, across] = [6.37, 3.25]
  sweep(fabric, skins, mx(364), mz(442), -Math.PI / 2, {
    outer: [along, across], ridge: along - across, eaves: 5.8, rise: 2.4, lift: .14, overhang: .75, tint: 0x9aa3a6, trim: 0x8b9396,
  })
}
