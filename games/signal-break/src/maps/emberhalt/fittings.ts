import { Vector3 } from 'three'
import type { Frame } from '../fabric.ts'
import { bend, bracket, pipe, turned, type Kit } from './details.ts'
import { onWall } from './faces.ts'
import { iron } from './finishes.ts'
import { m } from './plan.ts'

// A street lantern on a scrolled bracket, above everybody's head.
function lantern(kit: Kit, f: Frame, y: number) {
  const { fabric, skins } = kit, out = .64
  f.box(skins.plate, 0, y - .12, .016, .1, .86, .032)
  pipe(kit, bend(6, t => f.at(0, y + .16 * Math.sin(t * Math.PI * .8), .03 + (out - .03) * t)), .017, iron, 'steel', 6)
  pipe(kit, bracket(7, (rise, o) => f.at(0, y - .46 + .52 * rise, .03 + out * .62 * o)), .013, iron, 'steel', 6)
  const place = turned(f.at(0, y + .02, out), f.yaw + Math.PI / 4)
  fabric.lathe(skins.plate, place, [[.235, -.13], [.24, -.11], [.08, .0], [.06, .05], [.03, .09], [0, .1]], 4, { cast: false })
  fabric.lathe(skins.glaze, place, [[.12, -.55], [.205, -.13]], 4, { tint: 0xd9d4bd, cast: false })
  fabric.lathe(skins.plate, place, [[0, -.66], [.05, -.62], [.13, -.57], [.135, -.545]], 4, { cast: false })
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 2 * i, [c, s] = [Math.cos(a), Math.sin(a)]
    const at = (r: number, h: number) => new Vector3(r * c, h, -r * s).applyMatrix4(place)
    fabric.rod(skins.steel, at(.122, -.55), at(.21, -.13), .011, { tint: iron, cast: false }, 5)
  }
}

// Where they hang, in plan units, and which way their wall looks.
const lanterns: readonly (readonly [x: number, z: number, y: number, nx: number, nz: number])[] = [
  [45, 190, 1.65, 1, 0], [172, 62.7, 1.65, -.506, .863], [195, 126, 1.65, -1, 0], [118, 247, 1.65, 0, -1], [199, 126, 1.65, 1, 0],
  [289, 111, .6, 0, 1], [319, 242, 0, 1, 0], [411.5, 157, 0, 0, 1], [451.5, 113, 0, 0, 1], [333, 291.5, 0, 1, 0], [333, 412, 1.7, 1, 0],
  [401, 392, 1.8, -1, 0], [452, 326, 1.8, 0, -1], [401, 450, 1.8, -1, 0], [441, 540, 1.8, 1, 0], [358, 560, 1.8, -1, 0],
  [333, 540, 1.8, 1, 0], [284, 658, 4, 0, 1], [424.5, 630, 1.8, 0, 1], [488, 640, 1.8, -1, 0], [553, 560, 1.8, -1, 0],
  [557, 419, 0, 0, -1], [631, 221, 0, 1, 0], [628, 268, 0, 1, 0], [631, 320, 0, 1, 0], [592, 51, 3.6, 1, 0], [700, 120, 3.6, -1, 0],
  [69, 493.5, 1.65, 1, 0], [103, 430, 1.65, 0, 1], [202, 460.5, 1.65, -1, 0], [66, 594.5, 2.7, 1, 0], [41, 690, 4.2, 1, 0],
  [260, 610, 4.2, -1, 0], [580, 476, 0, 1, 0],
]

// Rain pipes run from the gutters down the corners of the houses.
const downpipes: readonly (readonly [x: number, z: number, y0: number, y1: number, nx: number, nz: number])[] = [
  [103.9, 58, 1.65, 9.3, 0, 1], [49, 140.5, 1.65, 8.3, 1, 0], [190, 209.5, 1.65, 9.2, -1, 0], [244.5, 111, 1.4, 8, 0, 1],
  [366, 111, 0, 8, 0, 1], [319, 220, 0, 8.6, 1, 0], [333, 295.6, 0, 8.8, 1, 0], [333, 419, 1.8, 8.8, 1, 0], [401, 341.5, 1.8, 9, -1, 0],
  [508.6, 323, 1.8, 9, 0, -1], [631, 212, 0, 9.6, 1, 0], [631, 338, 0, 9.6, 1, 0], [331.5, 658, 3.3, 10.8, 0, 1],
  [262, 658, 4.2, 10.8, 0, 1], [441, 516, 1.8, 9.6, 1, 0], [441, 588, 1.8, 9.6, 1, 0], [401, 439, 1.8, 9, -1, 0],
  [69, 448, 1.65, 7.8, 1, 0], [184, 430, 1.65, 8.8, 0, 1], [592, 30, 3.6, 10.4, 1, 0], [700, 158, .9, 8, -1, 0],
  [553, 512, 1.8, 8.8, -1, 0], [580, 515, 0, 8.8, 1, 0], [488, 654, 1.8, 8.6, -1, 0],
]

export function fittings(kit: Kit) {
  const { skins } = kit
  for (const [x, z, y, nx, nz] of lanterns) lantern(kit, onWall(kit.fabric, m(x), m(z), [nx, nz], [y + 2.6, y + 3.2]), y + 3.05)
  for (const [x, z, y0, y1, nx, nz] of downpipes) {
    const f = onWall(kit.fabric, m(x), m(z), [nx, nz], [y0 + .3, (y0 + y1) / 2, y1 - .3])
    pipe(kit, [f.at(0, y0 + .12, .085), f.at(0, y1, .085)], .047, iron, 'steel', 8)
    pipe(kit, [f.at(0, y0 + .14, .085), f.at(0, y0 + .03, .2)], .047, iron, 'steel', 8)
    f.box(skins.plate, 0, y1 + .06, .09, .24, .26, .17)
    for (let y = y0 + .8; y < y1 - .3; y += 1.9) f.box(skins.plate, 0, y, .06, .15, .05, .12, { cast: false })
  }
}
