import { Matrix4, Vector3 } from 'three'
import { spotOf } from '../../bodies.ts'
import { choices } from '../../choices.ts'
import type { Frame } from '../../fabric.ts'
import { turned, type Kit } from '../details.ts'
import { Front } from '../fronts.ts'
import { props } from '../layout.ts'
import { bank, mx, mz, yard } from '../plan.ts'
import { rooms } from './table.ts'

const straw = 0xd8bd8c, shade = 0xb79a6a, tin = 0xc6caca
const at = (x: number, y: number, z: number) => new Vector3(mx(x), y, mz(z))
const upright = (x: number, y: number, z: number) => turned(at(x, y, z), x)

// Rounds of bamboo, one on the other, below a woven lid.
function steamers({ fabric, skins }: Kit) {
  for (const { solid } of props.filter(p => p.kind === 'steamers')) {
    const s = spotOf(solid), r = s.w / 2, lid = .1, count = Math.round((s.h - lid) / .11), each = (s.h - lid) / count
    const place = turned(new Vector3(s.x, s.y, s.z), s.x)
    for (let k = 0; k < count; k++) {
      const y = k * each
      fabric.lathe(skins.steel, place, [[r, y + .004], [r, y + each * .72], [r, y + each * .72], [r - .012, y + each * .76]], 24,
        { tint: straw })
      fabric.lathe(skins.steel, place, [[r - .012, y + each * .74], [r - .012, y + each]], 24, { tint: shade, cast: false })
      for (const v of [.16, .56])
        fabric.lathe(skins.steel, place, [[r, y + each * v - .004], [r + .003, y + each * v], [r, y + each * v + .004]],
        24, { tint: shade, cast: false })
    }
    const y = s.h - lid
    fabric.lathe(skins.steel, place, [[r, y], [r, y + .028], [r, y + .028], [r * .8, y + .06], [r * .42, y + .088], [.03, y + .1],
      [0, y + .1]],
      24, { tint: straw })
    for (const [q, h] of [[.8, .06], [.42, .088]] as const)
      fabric.lathe(skins.steel, place, [[r * q + .012, y + h - .005], [r * q, y + h + .004], [r * q - .012, y + h + .005]], 24,
        { tint: shade, cast: false })
  }
}

// Dry peppers or maize on a string.
function strung({ fabric, skins }: Kit, f: Frame, u: number, y: number, long: number, tints: readonly number[], size: number) {
  const { between, pick } = choices(u * 3, y)
  for (let k = 0; k * .024 < long; k++) {
    const p = f.at(u + between(-.035, .035), y - k * .024, .05 + between(-.015, .025)), turn = between(0, 2 * Math.PI)
    const tip = p.clone().add(new Vector3(Math.cos(turn) * size * .6, -size, Math.sin(turn) * size * .6))
    fabric.rod(skins.glaze, p, tip, size * .15, { tint: pick(tints), cast: false }, 5, .3)
  }
}

// A range with two great woks and steamers below a hood of tin.
export function cooking(kit: Kit) {
  const { fabric, skins } = kit, top = bank + .95, iron = { tint: 0x3a3e40, cast: false }
  steamers(kit)
  for (const [z, covered] of [[118.5, true], [128, false]] as const) {
    const place = upright(357, top, z)
    fabric.lathe(skins.iron, place, [[.37, 0], [.415, .05], [.42, .085], [.41, .095], [.395, .09]], 28, { tint: 0x3a3e40 })
    // The bowl looks up, so its profile runs inwards. The range hides what lies deeper.
    fabric.lathe(skins.iron, place, [[.395, .09], [.33, .035], [.2, .012], [0, .006]], 28, { tint: 0x585d5e, cast: false })
    for (const s of [-1, 1])
      fabric.rod(skins.iron, at(357, top + .1, z).add(new Vector3(-.09, 0, s * .42)),
        at(357, top + .1, z).add(new Vector3(.09, 0, s * .42)), .012, iron, 6)
    // The doors of the fire below.
    const front = new Front(kit, [354, 112], [354, 137]), u = front.u(z)
    front.f.box(skins.iron, u, bank + .3, -.02, .44, .34, .05, { tint: 0x33373a })
    front.f.box(skins.iron, u, bank + .3, .012, .34, .24, .02, { tint: 0x4a4f51, cast: false })
    front.f.box(skins.iron, u + .1, bank + .3, .03, .03, .1, .02, { tint: 0x6b7072, cast: false })
    if (!covered) continue
    fabric.lathe(skins.plank, place, [[.375, .085], [.375, .12], [.375, .12], [0, .12]], 28, { tint: 0xf4e2c6 })
    for (const s of [-.13, .13]) fabric.box(skins.plank, mx(357) + s, top + .14, mz(z), .05, .035, .56, { tint: 0xe3cba6 })
  }
  // A pan of water and an oil can.
  fabric.lathe(skins.steel, upright(351.4, top, 133), [[.2, 0], [.21, .01], [.21, .3], [.21, .3], [.18, .33], [.03, .36], [.03, .38],
    [0, .38]], 20, { tint: tin })
  fabric.lathe(skins.steel, upright(332.6, top, 132.4), [[.09, 0], [.09, .24], [.09, .24], [.03, .29], [.03, .33], [0, .33]], 14,
    { tint: 0xa8a27c })

  // The hood hangs from the ceiling, clear of any head.
  const e = new Front(kit, [360, 108], [360, 137]).f, [low, high] = [bank + 2.12, bank + 2.62], metal = { tint: 0xd4d6d1 }
  const corner = (u: number, y: number, o: number) => e.at(u, y, o)
  const [a, b, c, d] = [corner(.1, low, .06), corner(3.5, low, .06), corner(.1, low, .98), corner(3.5, low, .98)]
  const [p, q, r, s] = [corner(.6, high, .06), corner(3, high, .06), corner(.6, high, .6), corner(3, high, .6)]
  for (const side of [[c, d, r, s], [a, c, p, r], [d, b, s, q]] as const) fabric.quad(skins.tin, ...side, metal)
  fabric.quad(skins.tin, a, b, c, d, { tint: 0x6b6a66 })
  e.box(skins.steel, 1.8, low + .03, .98, 3.42, .07, .03, { tint: 0xb9bab4, step: .9 })
  e.block(skins.tin, 1.8, (high + 6.2) / 2, .33, .5, 6.2 - high, .5, metal, 'tb')
  // Ladles from a rail, peppers and maize beside the hood.
  const rail = bank + 1.78, ladle = { tint: 0xb5b8b6, cast: false }
  fabric.rod(skins.iron, e.at(.3, rail, .1), e.at(3.3, rail, .1), .009, ladle, 6)
  for (let k = 0; k < 7; k++) {
    const u = .5 + k * .42, foot = rail - .3 - .06 * (k % 3)
    fabric.rod(skins.iron, e.at(u, rail, .115), e.at(u, foot, .115), .007, ladle, 5)
    fabric.lathe(skins.iron, turned(e.at(u, foot, .115), 0), [[0, -.09], [.045, -.075], [.062, -.03], [.062, -.03], [.055, -.03],
      [0, -.06]], 12, ladle)
  }
  const wall = new Front(kit, [354, 137], [331, 137]).f
  for (const [u, tints, size] of [[.3, [0x9b4a3a, 0x84392e], .07], [.52, [0x9b4a3a, 0x84392e], .07], [2.42, [0xcfa552, 0xbb8f40],
    .12]] as const)
    strung(kit, wall, u, bank + 2.3, .55, tints, size)
}

// Dishes under lids behind the counter, and fans over the hall.
export function serving(kit: Kit) {
  const { fabric, skins } = kit, top = yard + 1.05, { steel } = rooms.canteen
  for (let i = 0; i < 4; i++) for (const z of [274.6, 279.8]) {
    if (i === 3 && z > 276) continue
    fabric.lathe(skins.steel, upright(134.4 + 7.2 * i, top, z), [[.27, 0], [.28, .012], [.28, .03], [.265, .035], [.265, .035], [.25, .05],
      [.18, .095], [.03, .12], [.03, .12], [.03, .15], [0, .15]], 24, { tint: tin })
  }
  for (const [x, count] of [[155, 6], [158, 4]] as const) for (let k = 0; k < count; k++)
    fabric.lathe(skins.glaze, upright(x, top + k * .032, 279.8), [[.05, 0], [.1, .05], [.1, .056], [.088, .052], [0, .014]], 16,
      { tint: k % 3 ? 0xf1f0e8 : 0xdfe4e4, cast: false })
  // A rail keeps the queue away from the food.
  const { f } = new Front(kit, [130, 283], [161, 283]), pole = { tint: 0xc9cccb }
  for (const u of [.05, 1.94, 3.82]) fabric.rod(skins.steel, f.at(u, top, -.06), f.at(u, top + .42, -.06), .014, pole, 7)
  fabric.rod(skins.steel, f.at(.05, top + .42, -.06), f.at(3.82, top + .42, -.06), .014, pole, 7)

  const ceiling = 4.8, y = ceiling - .42
  for (const [x, z] of [[104, 326], [146, 326], [182, 322], [222, 326]] as const) {
    fabric.rod(skins.steel, at(x, ceiling, z), at(x, y, z), .014, { tint: steel, cast: false }, 6)
    fabric.lathe(skins.steel, new Matrix4().makeRotationX(Math.PI).setPosition(at(x, y + .08, z)),
      [[.03, 0], [.12, .02], [.13, .06], [.12, .11], [.03, .13], [0, .13]], 18, { tint: steel })
    for (let k = 0; k < 3; k++) {
      const angle = x + 2 * Math.PI * k / 3, middle = at(x, y + .02, z).add(new Vector3(.42 * Math.cos(angle), 0, -.42 * Math.sin(angle)))
      fabric.box(skins.steel, middle.x, middle.y, middle.z, .6, .012, .13, { tint: steel }, angle, .16)
    }
  }
}
