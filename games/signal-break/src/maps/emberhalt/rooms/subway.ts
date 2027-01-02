import { Vector3 } from 'three'
import { Frame } from '../../fabric.ts'
import { down } from '../../kit.ts'
import { band, curb, pipe, type Kit } from '../details.ts'
import { poster } from '../landmarks/platform.ts'
import { ceilings } from '../layout.ts'
import { m } from '../plan.ts'

const ceiling = ceilings.subway.bottom
const sky: readonly [number, number, number] = [.84, .95, 1]

// Glass prisms in the street above: a grid of round lenses in an iron frame.
function prisms(kit: Kit, x0: number, z0: number, x1: number, z1: number) {
  const { fabric, skins } = kit, [cols, rows] = [Math.round((x1 - x0) / .27), Math.round((z1 - z0) / .27)]
  const p = (x: number, z: number) => new Vector3(x, ceiling - .03, z)
  fabric.quad(skins.steel, p(x0, z0), p(x1, z0), p(x0, z1), p(x1, z1), { tint: 0x303735, grain: 12 })
  curb(kit, x0, z0, x1, z1, ceiling - .035, .07, .1)
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const [x, z] = [x0 + (x1 - x0) * (i + .5) / cols, z0 + (z1 - z0) * (j + .5) / rows]
    // Eight sides make a lens of this size round.
    fabric.sheet(skins.glow, 5, 2, (column, row, q, n) => {
      const a = Math.PI * column / 4
      q.set(x + Math.cos(a) * .095, ceiling - .045, z + (row ? -1 : 1) * Math.sin(a) * .095)
      n.set(0, -1, 0)
      return [.5 + .4 * Math.cos(a), row]
    }, { tint: 0xb9cfd0, cast: false })
  }
  for (const t of [.25, .75]) kit.shine(new Vector3(x0 + (x1 - x0) * t, ceiling - .22, (z0 + z1) / 2), 6.5, .4, sky, down)
}

// An opal globe on a bracket.
export function globe(kit: Kit, f: Frame, u: number, y: number, strength = 1.5) {
  const { fabric, skins } = kit, r = .125
  f.box(skins.plate, u, y - .06, .014, .09, .32, .028)
  pipe(kit, [f.at(u, y - .1, .02), f.at(u, y - .13, .14), f.at(u, y - .1, .26), f.at(u, y - .05, .29)], .013, 0x3a4742, 'steel', 6)
  kit.glow(f.at(u, y + .08, .29), r, 0xe0a468)
  fabric.lathe(skins.plate, f.place(u, y - .05, .29), [[.02, -.03], [.06, .0], [.07, .03], [.05, .035]], 12, { cast: false })
  kit.shine(f.at(u, y + .08, .5), strength, .12, [1, .8, .56])
}

export function subway(kit: Kit) {
  const { fabric, skins } = kit
  // The way runs along X. Its north wall carries the tile picture.
  const north = new Frame(fabric, m(212), m(287), [0, 1]), south = new Frame(fabric, m(329), m(329), [0, -1])
  const wide = 6.4, high = 1.92, u = m(268 - 212), y = .78
  for (const half of [0, 1]) north.sheet(skins.mural, u - wide / 2 * (1 - half), y, u + wide / 2 * half, y + high, .016,
    { picture: [.0005, half ? .0005 : .5005, .9995, half ? .4995 : .9995], grain: 14, cast: false })
  const edge = { tint: 0x7c2b22, step: 2, cast: false }
  for (const v of [y - .045, y + high + .045]) north.box(skins.glaze, u, v, .016, wide + .18, .09, .034, edge)
  for (const side of [-1, 1]) north.box(skins.glaze, u + side * (wide / 2 + .045), y + high / 2, .016, .09, high, .034, edge)
  poster(kit, south, 'engine', m(329 - 291), .9, 1.05, 1.56)

  prisms(kit, m(252), m(299), m(276), m(314))
  prisms(kit, m(294), m(299), m(318), m(314))
  for (const x of [236, 285, 325.5]) {
    fabric.box(skins.plate, m(x), ceiling - .09, m(308), .16, .18, m(42), { step: 2 })
    for (const side of [-1, 1]) fabric.box(skins.plate, m(x), ceiling - .19, m(308) + side * m(20.4), .22, .05, .2)
  }
  for (const x of [228, 246.5, 290, 309]) globe(kit, north, m(x - 212), 2.55, 1.4)
  for (const x of [264, 306]) globe(kit, south, m(329 - x), 2.55, 1.4)
  band(north, skins.steel, 0, m(329 - 212), ceiling - .12, .12, .03, { tint: 0x7c2b22, cast: false }, 0)
  band(south, skins.steel, 0, m(329 - 249), ceiling - .12, .12, .03, { tint: 0x7c2b22, cast: false }, 0)
}
