import { Vector3 } from 'three'
import { choices } from '../../choices.ts'
import { Frame } from '../../fabric.ts'
import { beam, type Kit } from '../details.ts'
import { green } from '../finishes.ts'
import { ceilings, sites } from '../layout.ts'
import { poster } from '../landmarks/platform.ts'
import { m } from '../plan.ts'
import { hang } from './shed.ts'
import { globe } from './subway.ts'

const floor = sites.b.y
const ceiling = ceilings.luggage.bottom
// Lamps with mantles burn whiter than bulbs.
const white: readonly [number, number, number] = [1, .9, .76]
const hides = [0xa37c5e, 0xbb9870, 0x775a47, 0x967056, 0xb08a63, 0x6b5548, 0x8a5448, 0x5d6f64, 0x536070] as const

// Racks against the wall, filled to the edges of their boards, so that shots at
// the flat wall hit a suitcase. One sees them from far outside through the
// scope, so every layer stands a few millimetres in front of the last.
function racks({ skins }: Kit, f: Frame, u0: number, u1: number, y0: number, cols: number, rows: number) {
  const { between, pick, chance } = choices(u0 + f.at(0, 0, 0).x, u1), w = (u1 - u0) / cols, h = .68
  f.sheet(skins.steel, u0, y0, u1, y0 + rows * h, .012, { tint: 0x1b1714, grain: 6, cast: false })
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const [a, b, y] = [u0 + i * w + .05, u0 + (i + 1) * w - .05, y0 + j * h + .03], full = h - .1
    if (chance(.08)) continue
    const stack = chance(.34) ? [full * between(.4, .5), full * between(.34, .46)] : [full * between(.72, .98)]
    let base = y
    for (const high of stack) {
      const wide = (b - a) * between(.78, .98), c = a + (b - a - wide) * between(0, 1) + wide / 2
      const tint = pick(hides), strap = pick([0x2c201a, 0x4a3326, 0x6f4c34])
      f.box(skins.leather, c, base + high / 2, .022, wide, high - .012, .032, { tint, cast: false })
      f.box(skins.leather, c, base + high * .63, .036, wide - .02, .014, .012, { tint: 0x1f1713, cast: false })
      for (const s of wide > .55 ? [-.28, .28] : [0]) {
        f.box(skins.leather, c + s * wide, base + high / 2, .04, .035, high - .02, .012, { tint: strap, cast: false })
        f.box(skins.steel, c + s * wide, base + high * .6, .045, .045, .045, .012, { tint: 0xa98545, cast: false })
      }
      f.box(skins.leather, c, base + high * .55, .047, .17, .028, .02, { tint: strap, cast: false })
      for (const s of [-1, 1]) for (const v of [.045, high - .05])
        f.box(skins.steel, c + s * (wide / 2 - .03), base + v, .037, .06, .06, .014, { tint: 0x8f7744, cast: false })
      base += high
    }
  }
  const oak = { tint: 0x9a7350, step: 2, cast: false }
  for (let i = 0; i <= cols; i++) f.box(skins.plank, u0 + i * w, y0 + rows * h / 2, .031, .06, rows * h, .07, oak)
  for (let j = 0; j <= rows; j++) f.box(skins.plank, (u0 + u1) / 2, y0 + j * h, .033, u1 - u0 + .06, .055, .074, oak)
  f.box(skins.plank, (u0 + u1) / 2, y0 + rows * h + .1, .045, u1 - u0 + .2, .14, .1, oak)
}

// A weighing machine against the wall: a brass-rimmed dial on a painted case.
function scales({ fabric, skins }: Kit, f: Frame, u: number) {
  const y = floor + 2.25, r = .6
  f.box(skins.painted, u, floor + .82, .03, .46, 1.64, .06, { tint: green, step: 1 })
  f.box(skins.steel, u, floor + .95, .062, .2, 1.1, .02, { tint: 0xa98545, cast: false })
  f.sheet(skins.prints, u - r, y - r, u + r, y + r, .03, { picture: [.502, .002, .998, .498], grain: 18, cast: false })
  fabric.lathe(skins.steel, f.place(u, y, 0, Math.PI / 2),
    [[r + .07, 0], [r + .07, .05], [r + .07, .05], [r + .02, .07], [r - .035, .05], [r - .035, .032]], 36, { tint: 0xa98545 })
  f.box(skins.steel, u + .17, y - .13, .045, .016, .5, .008, { tint: 0x8c2f22, cast: false }, 0, 2.25)
  f.box(skins.stone, u, floor + .05, .04, .6, .1, .08, { tint: 0xb9b2a4 })
}

export function luggage(kit: Kit) {
  const { fabric, skins } = kit
  const north = new Frame(fabric, m(99), m(309), [0, 1]), south = new Frame(fabric, m(104), m(378), [0, -1])
  const west = new Frame(fabric, m(48), m(378), [1, 0]), far = new Frame(fabric, m(140), m(331), [0, 1])
  racks(kit, north, .35, m(140 - 99) - .15, floor + 1.34, 5, 4)
  racks(kit, west, m(378 - 372), m(378 - 334), floor + 1.34, 6, 4)
  scales(kit, south, m(104 - 84))
  poster(kit, south, 'maple', m(104 - 66), floor + 1.38, 1.05, 1.56)
  poster(kit, far, 'viaduct', m(160 - 140), floor + 1.38, 1.05, 1.56)
  poster(kit, far, 'engine', m(176 - 140), floor + 1.38, 1.05, 1.56)

  // Trusses of oak carry the ceiling.
  for (const [x, z0, z1] of [[76, 310, 378], [112, 310, 378], [148, 331, 378], [184, 331, 378], [217, 331, 378]] as const) {
    fabric.box(skins.plank, m(x), ceiling - .17, m((z0 + z1) / 2), .24, .34, m(z1 - z0), { tint: 0x9a7350, step: 1.5 })
    for (const [z, s] of [[z0, 1], [z1, -1]] as const) {
      const foot = new Vector3(m(x), ceiling - 1.15, m(z) + s * .06), head = new Vector3(m(x), ceiling - .3, m(z) + s * .92)
      beam(kit, 'plank', foot, head, .14, .15, { tint: 0x9a7350 })
    }
  }
  for (const [x, z] of [[94, 344], [130, 346], [166, 355], [200, 358]] as const) hang(kit, m(x), ceiling, m(z), 1.35, 40, 1.25, white)
  // The passages at both ends and the stairs down to the subway.
  hang(kit, m(84), ceilings.north.bottom, m(292), .85, 13, 1, white)
  hang(kit, m(84), ceilings.north.bottom, m(262), .85, 13, 1, white)
  hang(kit, m(139), ceilings.south.bottom, m(404), .85, 13, 1, white)
  const stairs = new Frame(fabric, m(249), m(331), [-1, 0])
  globe(kit, stairs, m(9), floor + 1.9, 1.5)
}
