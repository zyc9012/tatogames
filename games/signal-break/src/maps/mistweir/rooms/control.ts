import { Vector3 } from 'three'
import { spotOf } from '../../bodies.ts'
import { choices } from '../../choices.ts'
import { Frame } from '../../fabric.ts'
import { down } from '../../kit.ts'
import { turned, type Kit } from '../details.ts'
import { dark } from '../finishes.ts'
import { Front } from '../fronts.ts'
import { props } from '../layout.ts'
import { mx, mz, yard } from '../plan.ts'
import { hang } from './pictures.ts'
import { roomAt, rooms } from './table.ts'

const at = (x: number, y: number, z: number) => new Vector3(mx(x), y, mz(z))
const lit = { red: 0xff6a4c, amber: 0xffc468, green: 0x86dd96, clear: 0xfff0d4 }

// A small lamp behind a coloured lens.
function pilot({ fabric, skins }: Kit, f: Frame, u: number, y: number, out: number, tint: number, r: number) {
  fabric.lathe(skins.bulb, f.place(u, y, out, Math.PI / 2), [[r, 0], [r * .8, r * .7], [0, r]], 7, { tint, cast: false })
}

function telephone({ fabric, skins }: Kit, p: Vector3, tint: number) {
  const f = new Frame(fabric, p.x, p.z, [-1, 0])
  f.box(skins.glaze, 0, p.y + .035, 0, .2, .07, .2, { tint })
  fabric.lathe(skins.glaze, f.place(0, p.y + .07, .03, .35), [[.06, 0], [.06, .012], [0, .014]], 16, { tint: 0xd9d6ca, cast: false })
  f.box(skins.glaze, 0, p.y + .12, -.05, .23, .035, .045, { tint })
  for (const s of [-1, 1]) f.box(skins.glaze, s * .095, p.y + .1, -.05, .045, .05, .055, { tint })
}

// The way of the water and of the current, with its lamps, above the desk of
// whoever keeps watch.
export function watching(kit: Kit) {
  const { fabric, skins } = kit, { f } = new Front(kit, [338, 420], [338, 456]), [wide, high, left, y] = [3.5, 1.2, .5, yard + 1.06]
  f.block(skins.steel, left + wide / 2, y + high / 2, .05, wide + .1, high + .1, .1, { tint: 0x7d8e99 }, 'k')
  hang(kit, new Frame(fabric, f.at(0, 0, .097).x, f.at(0, 0, .097).z, [-1, 0]), 'board', left + wide / 2, y, wide, high)
  // Places on the picture, in its pixels.
  const lamp = (px: number, py: number, tint: number, r: number) => pilot(kit, f, left + wide * px / 1022, y + high * (1 - py / 350), .108,
    tint, r)
  const { red, amber, green, clear } = lit
  for (let q = 0; q < 22; q++) lamp(300 + q * 32, 326, [green, green, amber, green, clear, green, red][q * 5 % 7]!, .017)
  for (const x of [420, 560, 700]) lamp(x, 129, red, .02)
  for (const x of [800, 850]) lamp(x, 75, x > 820 ? green : red, .02)
  kit.shine(f.at(2.3, y + .2, .6), .5, .1, [.7, 1, .8])

  const desk = at(332.6, yard + .8, 423)
  telephone(kit, desk.clone().add(new Vector3(0, 0, -.75)), 0x24282a)
  telephone(kit, desk.clone().add(new Vector3(0, 0, -.4)), 0x7d3a32)
  kit.put('Books', desk.x + .1, desk.y, desk.z + .75, 1.4, 1, { cast: false })
  const foot = desk.clone().add(new Vector3(.22, 0, .15)), shade = { tint: 0x5b7468, cast: false }
  fabric.lathe(skins.steel, turned(foot, 0), [[.09, 0], [.09, .02], [.02, .03], [.012, .3], [.012, .3], [0, .3]], 14, shade)
  fabric.lathe(skins.steel, turned(foot.clone().setY(foot.y + .28), 0), [[.14, 0], [.13, .02], [.05, .1], [0, .11]], 16, shade)
  kit.glow(foot.clone().setY(foot.y + .29), .03, 0xffd9a2)
  kit.shine(foot.clone().setY(foot.y + .26), 1.4, .05, [1, .8, .52], down)
  // The lake on the wall beside the door.
  hang(kit, new Front(kit, [291, 456], [291, 420]).f, 'chart', 1.6, yard + 1.42, 1.7, 1.18, { tint: 0xa38f70, wide: .05, deep: .035,
    wood: true })
}

// Three painted bars carry the current along the relay hall, above every
// head, and lamps tell which cabinet is alive.
export function relaying(kit: Kit) {
  const { fabric, skins } = kit, height = yard + 2.75, phases = [0xc4b182, 0x86998b, 0xab857a]
  const bars = (a: readonly [number, number], b: readonly [number, number]) => {
    const { f, length } = new Front(kit, a, b), count = Math.max(2, Math.round(length / 1.3))
    for (const [k, tint] of phases.entries()) {
      const y = height + .24 * k
      f.box(skins.steel, length / 2, y, .3, length - .16, .06, .014, { tint, step: 1.2, cast: false })
      for (let i = 0; i < count; i++) {
        const u = .3 + (length - .6) * i / (count - 1)
        fabric.lathe(skins.glaze, f.place(u, y, .06, Math.PI / 2), [[.05, 0], [.052, .04], [.034, .06], [.05, .09], [.034, .12],
          [.048, .15], [.03, .18], [.03, .21], [0, .21]], 10, { tint: 0x8a5a48, cast: false })
      }
    }
    for (let i = 0; i < count; i++)
      f.box(skins.steel, .3 + (length - .6) * i / (count - 1), height + .24, .03, .06, .66, .05, { tint: rooms.relays.frame })
  }
  for (const [a, b] of [[[380, 528], [331, 528]], [[331, 475], [365, 475]], [[299, 515], [299, 487]], [[443, 475], [467, 475]]] as const)
    bars(a, b)
  const { red, amber, green, clear } = lit
  for (const { solid } of props.filter(p => p.kind === 'cabinet')) {
    const s = spotOf(solid)
    if (roomAt(s.x, s.y + .1, s.z) !== rooms.relays) continue
    const long = Math.max(s.w, s.d), f = new Frame(fabric, s.x, s.z, s.w > s.d ? [0, -1] : [1, 0]), out = Math.min(s.w, s.d) / 2
    const { pick } = choices(s.x, s.z), leaves = Math.round(long / .85)
    for (let i = 0; i < leaves; i++) for (let k = 0; k < 5; k++) for (const v of [1.2, 1.12])
      pilot(kit, f, -long / 2 + long * (i + .5) / leaves - .2 + .1 * k, s.y + v, out + .002, pick([green, green, green, clear, amber, red]),
        .011)
  }
  for (const [a, b, u] of [[[396, 475], [415, 475], .6], [[380, 528], [331, 528], .5]] as const)
    hang(kit, new Front(kit, a, b).f, 'current', u, yard + 1.55, .5, .5)
}

// Heavy cables on brackets along the walls of the gallery.
export function crossing(kit: Kit) {
  const { fabric, skins } = kit, { frame } = rooms.gallery
  for (const [a, b] of [[[396, 443], [396, 382]], [[449, 384], [449, 409]], [[461, 409], [461, 468]], [[396, 468], [396, 443]]] as const) {
    const { f, length } = new Front(kit, a, b)
    for (let u = .4; u < length; u += 1.1) f.box(skins.steel, u, yard + 1.9, .09, .05, .42, .16, { tint: frame, cast: false })
    for (const [k, [y, r, tint]] of ([[2.06, .045, 0x303436], [1.95, .04, 0x5f4538], [1.85, .04, 0x303436],
      [1.76, .032, 0xa08048]] as const).entries()) {
      const run = (u: number) => f.at(u, yard + y + .012 * Math.sin(u * 5.7 + k * 2), .115 + .006 * Math.sin(u * 3.1 + k))
      for (let u = 0; u < length - .01; u += .55)
        fabric.rod(skins.iron, run(u), run(Math.min(length, u + .56)), r, { tint, cast: false }, 8)
    }
  }
}

// Two risers with wheels to shut them, in the corner below the stairs.
export function climbing(kit: Kit) {
  const { fabric, skins } = kit
  for (const [i, { solid }] of props.filter(p => p.kind === 'riser').entries()) {
    const s = spotOf(solid), r = s.w / 2, p = new Vector3(s.x, s.y, s.z), place = turned(p, 0), wheel = { tint: 0x9a5548, cast: false }
    fabric.lathe(skins.steel, place, [[r, 0], [r, s.h]], 18, { tint: i ? 0xa88478 : 0x929ea5 })
    for (const y of [.5, 1.9, 3.3])
      fabric.lathe(skins.steel, place, [[r, y], [r + .05, y], [r + .05, y], [r + .05, y + .05], [r + .05, y + .05], [r, y + .05]],
      18, { tint: i ? 0xa88478 : 0x929ea5 })
    const c = p.clone().add(new Vector3(0, 1.2, r + .1)), on = (k: number) => {
      const t = Math.PI * k / 6
      return c.clone().add(new Vector3(.15 * Math.cos(t), .15 * Math.sin(t), 0))
    }
    fabric.rod(skins.iron, p.clone().setY(c.y), c, .02, { tint: dark }, 7)
    for (let k = 0; k < 12; k++) fabric.rod(skins.steel, on(k), on(k + 1), .013, wheel, 6)
    for (let k = 0; k < 12; k += 3) fabric.rod(skins.steel, c, on(k), .009, wheel, 5)
  }
}
