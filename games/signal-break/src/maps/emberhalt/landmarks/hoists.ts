import { band, beam, pipe, type Kit } from '../details.ts'
import { onWall } from '../faces.ts'
import { green, iron } from '../finishes.ts'
import { m } from '../plan.ts'

// Loading doors of the stores, each below a jib with its chain. In plan units:
// the middle of the door, a height 3.35 m below it and the way the wall looks.
const hoists: readonly (readonly [x: number, z: number, y: number, nx: number, nz: number])[] = [
  [398, 157, 0, 0, 1], [343.5, 111, 0, 0, 1], [268, 111, 1.1, 0, 1], [242, 576, 3.5, 0, 1],
]

export function hoist(kit: Kit) {
  const { fabric, skins } = kit
  for (const [x, z, y, nx, nz] of hoists) {
    const w = 2.3, sill = y + 3.35, h = 2.5, f = onWall(fabric, m(x), m(z), [nx, nz], [sill, sill + h], w / 2 + .2)
    f.sheet(skins.painted, -w / 2, sill, w / 2, sill + h, .012, { tint: green, turn: true, grain: 10, cast: false })
    for (const side of [-1, 1]) f.box(skins.stone, side * (w / 2 + .11), sill + h / 2, .035, .22, h, .1, { step: 2 })
    f.box(skins.stone, 0, sill - .09, .09, w + .6, .18, .24, { step: 2 })
    f.box(skins.stone, 0, sill + h + .12, .05, w + .5, .24, .14, { step: 2 })
    f.box(skins.steel, 0, sill + h / 2, .02, .04, h, .03, { tint: 0x2c302f, cast: false })
    for (const t of [.2, .8]) for (const side of [-1, 1])
      f.box(skins.steel, side * w / 4, sill + h * t, .02, w / 2 - .14, .07, .024, { tint: 0x2c302f, cast: false })
    // The jib stands out from the wall, high above everybody's head.
    const top = sill + h + .75, out = 1.75
    beam(kit, 'plate', f.at(0, top, -.02), f.at(0, top, out), .12, .17)
    beam(kit, 'plate', f.at(0, top - .95, .04), f.at(0, top - .06, out * .72), .07, .09)
    f.box(skins.plate, 0, top - .42, .03, .2, 1.3, .06, { step: 2 })
    fabric.lathe(skins.steel, f.place(-.05, top - .2, out - .16, 0, Math.PI / 2),
      [[.05, 0], [.15, .01], [.12, .05], [.15, .09], [.05, .1]], 16, { tint: iron })
    pipe(kit, [f.at(0, top - .22, out - .03), f.at(0, sill + 1.05, out - .03)], .013, 0x2a2e2c, 'steel', 5)
    pipe(kit, [f.at(0, top - .22, out - .3), f.at(.02, sill + 1.6, out - .22), f.at(0, sill + .25, .12)], .01, 0x8d7a5c, 'steel', 5)
    // A ball weight keeps the chain taut above its hook.
    const hook = [[-.04, .86], [-.02, .74], [.05, .68], [.09, .74], [.08, .8]] as const
    fabric.lathe(skins.steel, f.place(0, sill + .86, out - .03),
      [[0, 0], [.06, .03], [.075, .09], [.06, .16], [.015, .2]], 10, { tint: 0x2c302f })
    pipe(kit, hook.map(([u, h]) => f.at(u, sill + h, out - .03)), .018, 0x2c302f, 'steel', 6)
    band(f, skins.plate, -.4, .4, top + .1, .05, .1, {}, 0)
  }
}
