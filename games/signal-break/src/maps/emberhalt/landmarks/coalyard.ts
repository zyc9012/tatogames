import { Vector3 } from 'three'
import { Frame } from '../../fabric.ts'
import type { Solid } from '../../geometry.ts'
import { tank } from '../buildings.ts'
import { band, bend, pipe, turned, type Kit } from '../details.ts'
import { iron, signalRed } from '../finishes.ts'
import { m } from '../plan.ts'

// The four walls of a box: where each begins, the way it looks and its length.
const sides = ({ x0, z0, x1, z1 }: Solid) =>
  [[x0, z1, 0, 1, x1 - x0], [x1, z0, 0, -1, x1 - x0], [x0, z0, -1, 0, z1 - z0], [x1, z1, 1, 0, z1 - z0]] as const

// The water tower: an iron tank of bolted plates on a base of brick.
export function waterTower(kit: Kit) {
  const { fabric, skins } = kit, { base, iron: box } = tank
  for (const [x, z, nx, nz, length] of sides(base)) {
    const f = new Frame(fabric, x, z, [nx, nz])
    f.sheet(skins.buff, 0, base.bottom, length, base.top, 0, { grain: 6, eaves: base.top })
    band(f, skins.stone, 0, length, base.top - .3, .2, .1)
  }
  for (const [x, z, nx, nz, length] of sides(box)) {
    const f = new Frame(fabric, x, z, [nx, nz]), count = 4, h = box.top - box.bottom
    f.sheet(skins.plate, 0, box.bottom, length, box.top, 0, { grain: 7 })
    for (let i = 0; i <= count; i++)
      f.box(skins.plate, .04 + (length - .08) * i / count, (box.top + box.bottom) / 2, .02, .09, h, .07, { step: 3 })
    for (const t of [0, .5, 1]) band(f, skins.plate, 0, length, box.bottom + (h - .1) * t, .1, .06)
    for (let i = 0; i < count; i++) for (const t of [.25, .75])
      f.box(skins.plate, length * (i + .5) / count, box.bottom + h * t, .01, .1, .1, .05, { tint: 0xb9c6be, cast: false })
  }
  const { x0, z0, x1, z1, bottom, top } = box, p = (x: number, y: number, z: number) => new Vector3(x, y, z)
  fabric.quad(skins.plate, p(x0, bottom, z0), p(x1, bottom, z0), p(x0, bottom, z1), p(x1, bottom, z1), { grain: 3 })
  fabric.quad(skins.steel, p(x0, top, z1), p(x1, top, z1), p(x0, top, z0), p(x1, top, z0), { grain: 2, tint: 0x8d9296 })

  // The crane that fills the tenders swings out over the yard.
  const f = new Frame(fabric, m(185), m(445), [0, 1]), u = m(8), y = 7.9
  pipe(kit, [f.at(u, 9.1, .16), f.at(u, 5.3, .16)], .11)
  for (const v of [5.6, 7.1, 8.7]) f.box(skins.steel, u, v, .1, .36, .07, .24, { tint: iron })
  const rise = bend(5, t => f.at(u, y + .25 * Math.sin(t * Math.PI / 2), .3 + .4 * t))
  const drop = bend(5, t => f.at(u, y + .22 - .4 * t * t, 3.2 + .32 * Math.sin(t * Math.PI / 2)))
  pipe(kit, [f.at(u, y, .16), ...rise, ...drop], .1)
  pipe(kit, [f.at(u, 9, .16), f.at(u, y + .28, 2.9)], .016)
  // A leather hose hangs from its end.
  fabric.lathe(skins.leather, turned(f.at(u, y - 1.95, 3.52), .3),
    [[.12, 0], [.135, .1], [.11, .5], [.125, .95], [.105, 1.4], [.13, 1.8]], 12, { tint: 0x5d4636 })
  const wheel = f.place(u, 6.4, .42, Math.PI / 2)
  fabric.lathe(skins.steel, wheel, [[.25, 0], [.27, .02], [.25, .04], [.23, .02], [.25, 0]], 20, { tint: signalRed })
  for (let i = 0; i < 3; i++) f.box(skins.steel, u, 6.4, .44, .5, .025, .02, { tint: signalRed }, 0, i * Math.PI / 3)
  pipe(kit, [f.at(u, 6.4, .2), f.at(u, 6.4, .46)], .025)
}
