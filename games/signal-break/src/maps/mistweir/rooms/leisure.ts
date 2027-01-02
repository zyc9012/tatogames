import { Vector3 } from 'three'
import { spotOf } from '../../bodies.ts'
import { choices } from '../../choices.ts'
import { Frame } from '../../fabric.ts'
import { fern } from '../../flora.ts'
import { turned, type Kit } from '../details.ts'
import { Front } from '../fronts.ts'
import { props } from '../layout.ts'
import { bank, dock, mx, mz } from '../plan.ts'
import { hang } from './pictures.ts'
import { drape } from './soft.ts'
import { rooms } from './table.ts'

const at = (x: number, y: number, z: number) => new Vector3(mx(x), y, mz(z))

// The valley in glass stones covers the wall that one sees all the way from
// the clubroom, between two ferns and above a bench.
export function welcoming(kit: Kit) {
  const { fabric, skins } = kit, { f } = new Front(kit, [466, 61], [466, 21]), { frame } = rooms.foyer
  hang(kit, f, 'mosaic', 2.5, bank + .86, 4.62, 2.03, { tint: 0xb09a78, wide: .07, deep: .06, wood: true })
  f.box(skins.oak, 2.5, bank + .43, .22, 2.9, .05, .34, { tint: 0xc0aa88 })
  for (const u of [1.25, 2.5, 3.75]) f.box(skins.steel, u, bank + .2, .22, .05, .4, .3, { tint: frame })
  for (const { solid } of props.filter(p => p.kind === 'tub')) {
    const s = spotOf(solid), r = s.w / 2, place = turned(new Vector3(s.x, s.y, s.z), 0)
    fabric.lathe(skins.glaze, place, [[r * .7, 0], [r * .74, .02], [r * .96, s.h * .72], [r * .98, s.h * .86], [r * .93, s.h * .9],
      [r * .93, s.h * .9], [r, s.h * .93], [r, s.h], [r, s.h], [r * .88, s.h], [r * .86, s.h - .05]], 24, { tint: 0x8d8170 })
    fabric.lathe(skins.earth, place, [[r * .88, s.h - .05], [0, s.h - .03]], 16)
    fern(kit, s.x, s.y + s.h - .05, s.z, .95)
  }
}

// Shelves with books. Their back stands against the wall.
function shelves(kit: Kit) {
  const { fabric, skins } = kit, wood = { tint: 0xc4ae8c }
  const spines = [0x8a5148, 0x5d6f80, 0x6d7a5e, 0xb39a68, 0x8c8478, 0xcfc4a8, 0x74584a, 0x4f6470]
  for (const { solid } of props.filter(p => p.kind === 'books')) {
    const s = spotOf(solid), f = new Frame(fabric, s.x, s.z, [-1, 0]), [w, d] = [s.d, s.w], boards = 5
    for (const u of [-w / 2 + .02, 0, w / 2 - .02]) f.block(skins.oak, u, s.y + s.h / 2, 0, .04, s.h, d, wood, 'b')
    f.block(skins.oak, 0, s.y + s.h / 2, 0, w - .04, s.h - .04, .03, wood, 'tblr')
    for (let k = 0; k <= boards; k++)
      f.box(skins.oak, 0, s.y + .06 + (s.h - .08) * k / boards, 0, w - .02, .035, d - .02, { ...wood, step: .7 })
    const room = (s.h - .08) / boards - .035
    for (let k = 0; k < boards; k++) {
      const { between, chance, pick } = choices(k, s.x), y = s.y + .078 + (s.h - .08) * k / boards
      for (let u = -w / 2 + .06; u < w / 2 - .08;) {
        const wide = between(.022, .06), high = room * between(.62, .93)
        if (Math.abs(u + wide / 2) < .05 || chance(.05)) { u += chance(.5) ? .05 : .12; continue }
        // Upright backs, each a little deeper or shallower than its neighbour.
        const out = between(0, .03), lean = chance(.08) ? .16 : 0
        f.box(skins.cloth, u + wide / 2, y + high / 2, d / 2 - .18 + out, wide - .003, high, .16, { tint: pick(spines), cast: false }, 0,
          lean)
        u += wide + lean * .4
      }
    }
  }
}

// A stage with a curtain round the screen, paper chains, and shelves of books.
export function gathering(kit: Kit) {
  const { fabric, skins } = kit, { f } = new Front(kit, [606, 24], [654, 24]), top = dock + 2.55
  const velvet = 0x80534c
  drape(kit, f, .1, 2.25, top, dock + .06, .1, { folds: 9, deep: .045, tint: velvet, seed: 1 })
  drape(kit, f, 3.75, 5.9, top, dock + .06, .1, { folds: 9, deep: .045, tint: velvet, seed: 4 })
  drape(kit, f, 0, 6, top + .02, top - .34, .17, { folds: 22, deep: .025, tint: 0x6f4842, seed: 2 })
  f.box(skins.oak, 3, top + .06, .13, 6.1, .12, .22, { tint: 0xb59d7b })
  f.sheet(skins.plaster, 2.2, dock + .62, 3.8, top - .2, .03, { tint: 0xfafaf6, cast: false })
  f.box(skins.iron, 3, dock + .6, .035, 1.64, .035, .035, { tint: 0x3d4244, cast: false })
  shelves(kit)

  // Chains of coloured paper hang from corner to corner, faded by many summers.
  const colours = [0xbf8f83, 0xcdb988, 0x9caf98, 0xdcd8ca, 0x93a4b0], y = dock + 2.72
  for (const [a, b, sag] of [
    [[597, 25], [654, 51], .3], [[597, 51], [654, 25], .34], [[656, 22], [704, 54], .3], [[656, 54], [704, 22], .34],
    [[546, 25], [591, 54], .26], [[546, 54], [591, 25], .3],
  ] as const) {
    const [p, q] = [at(a[0], y, a[1]), at(b[0], y, b[1])], way = q.clone().sub(p), count = Math.round(way.length() / .088)
    const yaw = Math.atan2(-way.z, way.x)
    for (let k = 0; k < count; k++) {
      const t = (k + .5) / count, c = p.clone().lerp(q, t).setY(y - 4 * sag * t * (1 - t)), r = .055
      // Each link stands across the one before it, as in any chain.
      const place = turned(c, yaw, k % 2 ? Math.PI / 2 : 0), paint = { tint: colours[(k + a[0]) % colours.length]!, cast: false }
      fabric.lathe(skins.cloth, place, [[r, -.015], [r, .015]], 9, paint)
      fabric.lathe(skins.cloth, place, [[r - .002, .015], [r - .002, -.015]], 9, paint)
    }
  }
}
