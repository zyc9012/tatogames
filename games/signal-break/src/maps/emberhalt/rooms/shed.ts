import { Vector3 } from 'three'
import { Frame } from '../../fabric.ts'
import { down } from '../../kit.ts'
import { archway, beam, bend, curb, filling, pipe, surround, turned, type Kit } from '../details.ts'
import { cream, signalRed } from '../finishes.ts'
import { gateRoofs } from '../layout.ts'
import { m } from '../plan.ts'

const roof = gateRoofs.long
// Daylight through the roof of the shed is cool against its lamps.
const daylit: readonly [number, number, number] = [.80, .92, 1]

// A driving wheel of an engine, hung on the wall: rim, spokes and balance weight.
function wheel({ fabric, skins }: Kit, f: Frame, u: number, y: number, r: number, turn: number) {
  const flat = f.place(u, y, .012, Math.PI / 2), red = signalRed
  fabric.lathe(skins.steel, flat, [[r, 0], [r, .07], [r, .07], [r * .93, .075], [r * .93, .075]], 40, { tint: 0xa9a49a })
  fabric.lathe(skins.steel, flat, [[r * .93, .06], [r * .93, .065], [r * .84, .065], [r * .84, .065], [r * .84, 0]], 40, { tint: red })
  fabric.lathe(skins.steel, flat, [[r * .2, 0], [r * .2, .09], [r * .2, .09], [r * .1, .1], [r * .1, .13], [r * .1, .13], [0, .13]], 20,
    { tint: red })
  const spokes = 14
  for (let i = 0; i < spokes; i++) {
    const a = turn + 2 * Math.PI * i / spokes, mid = r * .52
    f.box(skins.steel, u + Math.cos(a) * mid, y + Math.sin(a) * mid, .035, r * .7, .05 * r, .045, { tint: red, step: 1 }, 0, a)
  }
  // The weight fills a part of the rim.
  fabric.sheet(skins.steel, 9, 2, (column, row, p, n) => {
    const a = turn + 1.9 - column / 8 * 1.15, s = row ? r * .86 : r * (.66 - .1 * Math.sin(column / 8 * Math.PI))
    p.copy(f.at(u + Math.cos(a) * s, y + Math.sin(a) * s, .068))
    n.copy(f.out)
    return [column * .1, row * .2]
  }, { tint: red })
  const pin = f.place(u + Math.cos(turn - .68) * r * .42, y + Math.sin(turn - .68) * r * .42, .06, Math.PI / 2)
  fabric.lathe(skins.steel, pin, [[r * .09, 0], [r * .09, .07], [r * .09, .07], [0, .07]], 14, { tint: 0xa9a49a })
}

// Fan windows over both gates, in rings of stone.
function fronts(kit: Kit) {
  const { skins } = kit, wide = m(30), u = m(531) - roof.x0, y = roof.bottom
  for (const [x, z, n] of [[roof.x1, roof.z0, -1], [roof.x0, roof.z1, 1]] as const) {
    const f = new Frame(kit.fabric, x, z, [0, n]), c = n > 0 ? u : roof.x1 - m(531), spring = .42, rise = 1.72
    f.box(skins.plate, c, y + .17, .03, wide + .5, .34, .1, { step: 2 })
    filling(f, skins.glass, c, y + .3, wide - .2, spring - .3, rise, .01, { tint: 0x1b2226 })
    surround(f, skins.stone, c, y + .02, archway(wide, spring, rise, 18), .32, .1)
    for (let i = 1; i < 8; i++) {
      const a = Math.PI * i / 8, [cos, sin] = [Math.cos(a), Math.sin(a)], from = f.at(c + .46 * cos, y + spring + .46 * sin, .035)
      beam(kit, 'steel', from, f.at(c + (wide / 2 - .03) * cos, y + spring + (rise - .03) * sin, .035), .035, .045, { tint: cream })
    }
    for (const r of [.46, 1.15]) {
      const arc = bend(14, t => f.at(c - r * Math.cos(t * Math.PI), y + spring + r * .86 * Math.sin(t * Math.PI), .035))
      pipe(kit, arc, .02, cream, 'steel', 6)
    }
  }
}

export function shed(kit: Kit) {
  const { fabric, skins } = kit, { bottom } = roof
  fronts(kit)
  const west = new Frame(fabric, m(508), m(427), [1, 0]), east = new Frame(fabric, m(554), m(498), [-1, 0])
  // The wheels hang higher where the floor rises to the south.
  for (const [z, turn] of [[437, .3], [452, .9]] as const) wheel(kit, west, m(427 - z), 3.05, .98, turn)
  for (const [z, turn] of [[456, 2.1], [471, 1.2], [486, 1.7]] as const) wheel(kit, east, m(z - 498), 3.1 + (z - 452) * .033, .86, turn)

  // Three skylights, and a lamp under each of the beams between them.
  for (const z of [436, 462, 488]) {
    const [x0, x1, z0, z1] = [m(519), m(543), m(z - 5), m(z + 5)], cols = 5
    curb(kit, x0, z0 - .045, x1, z1 + .045, bottom - .05, .12, .09)
    for (let i = 0; i < cols; i++) {
      const [a, b] = [x0 + (x1 - x0) * i / cols + .045, x0 + (x1 - x0) * (i + 1) / cols - .045]
      if (i) fabric.box(skins.plate, a - .045, bottom - .035, (z0 + z1) / 2, .05, .07, z1 - z0, { step: 2 })
      const p = (x: number, c: number) => new Vector3(x, bottom - .012, c)
      fabric.quad(skins.glow, p(a, z0), p(b, z0), p(a, z1), p(b, z1), { tint: 0xa3b3ba, grain: 3, cast: false, picture: [0, 0, 1, 1] })
    }
    for (const x of [527, 535]) kit.shine(new Vector3(m(x), bottom - .2, m(z)), 7.5, .35, daylit, down)
  }
  for (const z of [449, 475]) {
    fabric.box(skins.plank, m(531), bottom - .11, m(z), m(46), .22, .2, { tint: 0x8a7460 })
    hang(kit, m(531), bottom - .22, m(z), .75, 3.2)
  }
}

// A shade of green enamel on a rod, with a bare bulb in it.
export function hang(kit: Kit, x: number, ceiling: number, z: number, drop: number, strength: number, scale = 1,
  color: readonly [number, number, number] = [1, .78, .5]) {
  const { fabric, skins } = kit, y = ceiling - drop, place = turned(new Vector3(x, y, z), x)
  pipe(kit, [new Vector3(x, ceiling, z), new Vector3(x, y + .18 * scale, z)], .012, 0x1f2422, 'steel', 6)
  const shade = (profile: readonly (readonly [r: number, h: number])[], tint: number) =>
    fabric.lathe(skins.glaze, place, profile.map(([r, h]) => [r * scale, h * scale]), 24, { tint, cast: false })
  shade([[.27, 0], [.28, .008], [.15, .12], [.075, .16], [.06, .25], [.06, .25], [0, .26]], 0x2f5546)
  shade([[0, .13], [.13, .105], [.26, -.002], [.27, 0]], 0xe8e6da)
  kit.glow(new Vector3(x, y + .03 * scale, z), .05 * scale)
  kit.shine(new Vector3(x, y - .08, z), strength, .1, color, down)
  kit.shine(new Vector3(x, y - .1, z), strength * .22, .08, color)
}
