import { Matrix4, Vector3 } from 'three'
import { surfaceAt } from '../../simulation/collision.ts'
import { spotOf, type Spot } from '../bodies.ts'
import { choices } from '../choices.ts'
import { crate } from '../crates.ts'
import { Frame, type Paint, type Skin } from '../fabric.ts'
import { bunk, insulator, insulators, runner, television, wall } from './bodies.ts'
import { turned, window, type Kit } from './details.ts'
import { chalk, dark, frame as green, sill, steel } from './finishes.ts'
import { props, solids, type PropKind } from './layout.ts'
import { roomAt } from './rooms/table.ts'
import { transformer } from './works.ts'

// Steel takes the colours of the room it stands in: a main coat and its edges.
interface Place extends Spot { frame: Frame, metal: Skin, coat: number, edge: number }

const paintwork = 0xf0f6f1
const wood = [0xf2dfc4, 0xe2cdae, 0xfaeacf] as const

// Machines came in cases of planks, larger ones in two halves.
function cases({ skins }: Kit, s: Place) {
  const { pick, between } = choices(s.x, s.z)
  const across = Math.max(1, Math.round(s.w / 2.3)), layers = s.h > 1.75 ? 2 : 1
  for (let k = 0; k < layers; k++) for (let i = 0; i < across; i++) {
    const [w, h] = [s.w / across, s.h / layers]
    crate(skins.plank, s.frame, -s.w / 2 + w * (i + .5), s.y + k * h, 0, w - (k ? .05 : .01), h - .004, s.d - (k ? .05 : .01), pick(wood),
      k ? between(-.02, .02) : 0, 0xfff0d6)
  }
}

// Cast blocks wait on timbers to be lifted by the loops in their tops.
function precast({ fabric, skins }: Kit, s: Place) {
  const f = s.frame
  f.block(skins.cast, 0, s.y + s.h / 2 + .03, 0, s.w, s.h - .06, s.d, { ground: [s.y, s.y], eaves: s.y + s.h + .2, grain: 11, shift: s.x },
    'b')
  for (const u of [-.3, .3]) f.box(skins.plank, u * s.w, s.y + .035, 0, .16, .07, s.d - .02, { tint: wood[0] })
  // Worn upright edges, except where something else stands against them.
  for (const [u, o] of [[-1, 1], [1, 1], [-1, -1], [1, -1]] as const) {
    const y = s.y + s.h / 2 + .03, corner = f.at(u * (s.w / 2 + .012), y, o * (s.d / 2 + .012))
    if (solids.some(other => other.bottom < y && surfaceAt(other, corner, .01) > y)) continue
    f.box(skins.cast, u * (s.w / 2 - .02), y, o * (s.d / 2 - .02), .055, s.h - .08, .055, { tint: sill }, 0, 0)
  }
  for (const u of [-.27, .27]) {
    const at = (du: number, y: number) => f.at(u * s.w + du, s.y + s.h + y, 0)
    fabric.rod(skins.rust, at(-.09, -.02), at(-.07, .09), .013, {}, 6)
    fabric.rod(skins.rust, at(-.07, .09), at(.07, .09), .013, {}, 6)
    fabric.rod(skins.rust, at(.07, .09), at(.09, -.02), .013, {}, 6)
  }
}

// The old runner lies on timbers, its blades worn bright by the water.
function turbine({ fabric, skins }: Kit, s: Place) {
  const { radius: R, skid, turn } = runner
  const place = turned(s.frame.at(0, s.y + skid, 0), s.yaw + turn)
  for (const o of [-.55, .55]) s.frame.box(skins.plank, 0, s.y + skid / 2, o, s.w - .2, skid, .22, { tint: wood[1] })
  const h = s.h - skid
  // Profiles run up their outer side.
  const crown = (u: number) => [R * (.98 - .74 * u ** .8), h * (.88 - .44 * u ** 1.7)] as const
  const band = (u: number) => [R * (.98 - .1 * u - .08 * u * u), h * (runner.band - .02 - .42 * u)] as const
  const iron: Paint = { tint: 0xe9e4da }
  fabric.lathe(skins.rust, place, [[0, h * .34], [.16 * R, h * .38], ...Array.from({ length: 9 }, (_, i) => crown(1 - i / 8)),
    [R, h * runner.crown], [.95 * R, h * .97], [.95 * R, h * .97], [.29 * R, h * .97], [.27 * R, h], [.27 * R, h], [0, h]], 40, iron)
  fabric.lathe(skins.rust, place, [[R * .84, h * .02], [R * .96, h * .02], [R, h * .06], [R, h * runner.band], [R, h * runner.band],
    [R * .98, h * runner.band], ...Array.from({ length: 7 }, (_, i) => band(i / 6))], 40, iron)
  // Nothing shows between the blades but the dark of the hub.
  fabric.lathe(skins.rust, place, [[R * .7, h * .05], [R * .78, h * .5], [R * .5, h * .9]], 24, { tint: 0x4a4540 })
  for (let b = 0; b < runner.blades; b++) for (const side of [1, -1]) {
    const from = 2 * Math.PI * b / runner.blades
    const at = (i: number, j: number) => {
      const [u, w] = [i / 7, j / 4], [c, d] = [crown(u), band(u)]
      const [r, y] = [c[0] + (d[0] - c[0]) * w, c[1] + (d[1] - c[1]) * w]
      const angle = from + 1.05 * u ** 1.25 * (1 - .25 * w) + .12 * Math.sin(Math.PI * w) + side * .012
      return new Vector3(r * Math.cos(angle), y, r * Math.sin(angle)).applyMatrix4(place)
    }
    fabric.sheet(skins.rust, 8, 5, (i, j, p, n) => {
      const column = side > 0 ? i : 7 - i
      p.copy(at(column, j))
      const across = at(Math.min(7, column + 1), j).sub(at(Math.max(0, column - 1), j)),
        down = at(column, Math.min(4, j + 1)).sub(at(column, Math.max(0, j - 1)))
      n.crossVectors(across, down).normalize().multiplyScalar(side)
      return [column * .1, j * .1]
    }, { tint: 0xf4efe6 })
  }
  for (let i = 0; i < 10; i++) {
    const angle = 2 * Math.PI * i / 10
    fabric.lathe(skins.iron, place.clone().multiply(new Matrix4().makeTranslation(.22 * R * Math.cos(angle), h, .22 * R * Math.sin(angle))),
      [[.026, 0], [.026, .04], [0, .04]], 6, { tint: steel })
  }
}

function barrel({ fabric, skins }: Kit, s: Place) {
  const { pick } = choices(s.x, s.z)
  const r = s.w * .49, h = s.h, rusty = pick([false, true, false])
  const [skin, tint] = rusty ? [skins.rust, 0xb7b2aa] : [s.metal, s.coat]
  fabric.lathe(skin, turned(s.frame.at(0, s.y, 0), s.x), [[0, .02], [r * .96, .02], [r, 0], [r, .03], [r * .97, .05], [r * .97, h * .32],
    [r, h * .33], [r, h * .35], [r * .97, h * .36],
    [r * .97, h * .64], [r, h * .65], [r, h * .67], [r * .97, h * .68], [r * .97, h - .05], [r, h - .03], [r, h], [r * .95, h],
      [r * .95, h], [r * .94, h - .025], [0, h - .025]], 20, { tint })
  fabric.lathe(skins.iron, turned(s.frame.at(r * .6, s.y + h - .025, 0), 0), [[.035, 0], [.035, .018], [0, .018]], 8, { tint: dark })
}

// A length of the penstock with flanges, standing on its rim.
function segment({ fabric, skins }: Kit, s: Place) {
  const R = s.h / 2, half = s.d / 2
  const place = turned(s.frame.at(0, s.y + R, 0), s.yaw, Math.PI / 2)
  fabric.lathe(s.metal, place, [[R - wall, -half + .02], [R - .06, -half], [R, -half], [R, -half], [R, -half + .07], [R, -half + .07],
    [R - .08, -half + .08], [R - .08, half - .08],
    [R, half - .07], [R, half - .07], [R, half], [R, half], [R - .06, half], [R - wall, half - .02], [R - wall, half - .02],
      [R - wall, -half + .02]], 36, { tint: s.coat })
  for (let i = 0; i < 18; i++) for (const side of [-1, 1]) {
    const angle = 2 * Math.PI * i / 18
    const at = s.frame.at((R - .045) * Math.cos(angle), s.y + R + (R - .045) * Math.sin(angle), side * half)
    fabric.lathe(skins.iron, turned(at, s.yaw, side * Math.PI / 2), [[.02, 0], [.02, .025], [0, .025]], 6, { tint: steel, cast: false })
  }
  for (const u of [-.5, .5]) s.frame.box(skins.plank, u, s.y + .06, 0, .22, .12, s.d + .1, { tint: wood[1] }, 0, u > 0 ? .35 : -.35)
}

function porcelain({ fabric, skins }: Kit, s: Place) {
  const { pick } = choices(s.x, s.z)
  for (const o of [-1, 0, 1])
    s.frame.box(skins.plank, 0, s.y + insulator.pallet - .015, o * (s.d / 2 - .06), s.w, .03, .11, { tint: wood[0] })
  for (const u of [-1, 0, 1]) s.frame.box(skins.plank, u * (s.w / 2 - .05), s.y + .045, 0, .09, .09, s.d, { tint: wood[1] })
  for (const [u, o] of insulators(s)) {
    const h = s.h - insulator.pallet, sheds = 6
    const profile: [number, number][] = [[0, 0], [.13, 0], [.13, 0], [.13, .07], [.075, .09]]
    for (let k = 0; k < sheds; k++) {
      const y = .12 + (h - .22) * k / sheds, step = (h - .22) / sheds
      profile.push([.08, y], [insulator.radius, y + step * .35], [insulator.radius, y + step * .35],
        [insulator.radius * .97, y + step * .46], [.085, y + step * .8])
    }
    profile.push([.09, h - .08], [.11, h - .07], [.11, h - .07], [.11, h], [.11, h], [0, h])
    fabric.lathe(skins.glaze, turned(s.frame.at(u, s.y + insulator.pallet, o), u), profile, 14,
      { tint: pick([0x7a4632, 0x86503a, 0x6f3e2d]) })
  }
}

// Old sleepers, each layer across the one below.
function sleepers({ skins }: Kit, s: Place) {
  const { between, pick } = choices(s.x, s.z)
  const layers = Math.round(s.h / .18), each = s.h / layers
  for (let k = 0; k < layers; k++) {
    const lengthwise = k % 2 === 0
    const [long, wide] = lengthwise ? [s.d, s.w] : [s.w, s.d]
    const count = Math.round(wide / .27)
    for (let i = 0; i < count; i++) {
      const at = -wide / 2 + wide * (i + .5) / count, w = wide / count - .012
      const slip = between(-.02, .02)
      s.frame.box(skins.plank, lengthwise ? at : slip, s.y + each * (k + .5), lengthwise ? slip : at, lengthwise ? w : long - .05,
        each - .008, lengthwise ? long - .05 : w,
        { tint: pick([0x9f9184, 0x8c8076, 0xb0a294]) })
    }
  }
}

// Steel cabinets in a row, with doors, louvres and lamps.
function cabinet({ fabric, skins }: Kit, s: Place) {
  const turn = s.d > s.w
  const f = turn ? new Frame(fabric, s.x, s.z, [s.frame.right.x, s.frame.right.z]) : s.frame
  const [w, d] = turn ? [s.d, s.w] : [s.w, s.d]
  const tall = s.h > 1.7
  for (const side of [1, -1]) {
    const p = f.at(0, 0, side * d / 2), face = new Frame(fabric, p.x, p.z, [f.out.x * side, f.out.z * side])
    const count = Math.max(1, Math.round(w / (tall ? .85 : 1.1)))
    face.sheet(s.metal, -w / 2, s.y + .08, w / 2, s.y + s.h - .05, -.025, { tint: s.coat })
    for (let i = 0; i < count; i++) {
      const u = -w / 2 + w * (i + .5) / count, leaf = w / count - .05
      face.box(s.metal, u, s.y + s.h / 2 + .02, -.012, leaf, s.h - .24, .024, { tint: s.coat })
      for (let k = 0; k < 5; k++) face.box(skins.iron, u, s.y + .3 + k * .05, .001, leaf * .6, .016, .006, { tint: 0x333a37, cast: false })
      face.box(skins.iron, u + leaf / 2 - .07, s.y + s.h * .55, .012, .025, .14, .03, { tint: dark, cast: false })
      if (!tall) continue
      for (const q of [-.17, .17]) {
        fabric.lathe(skins.glaze, face.place(u + q, s.y + 1.66, 0, Math.PI / 2), [[.095, 0], [.095, .018], [0, .018]], 18,
          { tint: 0xe9e8dc, cast: false })
        face.box(skins.iron, u + q + .015, s.y + 1.67, .021, .008, .075, .003, { tint: dark, cast: false }, 0, .5 - q * 3)
      }
      for (const [k, tone] of [0x7c2e22, 0xd8b26a, 0x4d7a5c].entries())
        fabric.lathe(skins.glaze, face.place(u - .15 + .15 * k, s.y + 1.36, 0, Math.PI / 2), [[.022, 0], [.022, .02], [0, .026]], 8,
          { tint: tone, cast: false })
    }
  }
  for (const side of [1, -1]) {
    const p = f.at(side * w / 2, 0, 0)
    new Frame(fabric, p.x, p.z, [f.right.x * side, f.right.z * side]).sheet(s.metal, -d / 2 + .02, s.y + .08, d / 2 - .02,
      s.y + s.h - .05, -.006, { tint: s.coat })
  }
  f.box(s.metal, 0, s.y + s.h - .03, 0, w, .06, d, { tint: s.edge })
  f.box(skins.iron, 0, s.y + .04, 0, w - .06, .08, d - .06, { tint: dark })
}

// Kitchen and serving counters: plastered below, with a slab of terrazzo.
function counter({ skins }: Kit, s: Place) {
  const f = s.frame
  f.block(skins.tile, 0, s.y + (s.h - .06) / 2, 0, s.w - .04, s.h - .06, s.d - .04, { tint: 0xfaf6ea, ground: [s.y, s.y] }, 'tb')
  f.block(skins.terrazzo, 0, s.y + s.h - .03, 0, s.w, .06, s.d, { tint: 0xf4f6f1, grain: 11 })
  f.box(skins.rough, 0, s.y + .05, 0, s.w - .02, .1, s.d - .02, { tint: 0xb6bab0 })
}

function locker({ fabric, skins }: Kit, s: Place) {
  const turn = s.d > s.w
  const f = turn ? new Frame(fabric, s.x, s.z, [s.frame.right.x, s.frame.right.z]) : s.frame
  const [w, d] = turn ? [s.d, s.w] : [s.w, s.d]
  f.block(s.metal, 0, s.y + s.h / 2, 0, w - .02, s.h, d - .03, { tint: s.coat }, 'b')
  const count = Math.max(2, Math.round(w / .42))
  for (const side of [1, -1]) {
    const p = f.at(0, 0, side * (d / 2 - .015)), face = new Frame(fabric, p.x, p.z, [f.out.x * side, f.out.z * side])
    for (let i = 0; i < count; i++) {
      const u = -w / 2 + w * (i + .5) / count, leaf = w / count - .025
      face.box(s.metal, u, s.y + s.h / 2 + .02, .004, leaf, s.h - .16, .018, { tint: s.coat })
      for (const y of [.3, .36, s.h - .36, s.h - .3])
        face.box(skins.iron, u, s.y + y, .015, leaf * .5, .016, .004, { tint: 0x333a37, cast: false })
      face.box(skins.iron, u + leaf / 2 - .05, s.y + s.h * .52, .02, .02, .09, .02, { tint: dark, cast: false })
    }
  }
}

function planter({ skins }: Kit, s: Place) {
  s.frame.block(skins.cast, 0, s.y + s.h / 2, 0, s.w, s.h, s.d, { ground: [s.y, s.y], eaves: s.y + s.h + .1 }, 'tb')
  for (const [u, o, w, d] of [[0, 1, s.w, .09], [0, -1, s.w, .09], [1, 0, .09, s.d - .18], [-1, 0, .09, s.d - .18]] as const)
    s.frame.box(skins.cast, u * (s.w / 2 - .045), s.y + s.h - .02, o * (s.d / 2 - .045), w, .06, d, { tint: sill })
  s.frame.block(skins.earth, 0, s.y + s.h - .09, 0, s.w - .1, .06, s.d - .1, {}, 'b')
}

// A small house for the gauges, or for the pump beside the ramp.
function kiosk(kit: Kit, s: Place) {
  const { fabric, skins } = kit
  const f = s.frame
  f.block(skins.board, 0, s.y + (s.h - .2) / 2, 0, s.w - .12, s.h - .2, s.d - .12, { ground: [s.y, s.y], eaves: s.y + s.h - .15 }, 'tb')
  f.block(skins.cast, 0, s.y + s.h - .1, 0, s.w, .2, s.d, { tint: sill, grain: 9 })
  for (const side of [1, -1]) {
    const p = f.at(0, 0, side * (s.d / 2 - .06)), face = new Frame(fabric, p.x, p.z, [f.out.x * side, f.out.z * side])
    face.sheet(skins.gate, -.42, s.y, .42, s.y + 2, .012, { tint: 0xe9efe9, cast: false })
    for (const u of [-.45, .45]) face.box(s.metal, u, s.y + 1.02, .02, .07, 2.06, .06, { tint: s.edge })
    face.box(s.metal, 0, s.y + 2.05, .02, .97, .07, .06, { tint: s.edge })
    face.box(skins.iron, .3, s.y + 1, .04, .1, .02, .02, { tint: dark, cast: false })
  }
  for (const side of [1, -1]) {
    const p = f.at(side * (s.w / 2 - .06), 0, 0), face = new Frame(fabric, p.x, p.z, [f.right.x * side, f.right.z * side])
    if (s.d > 1.4) window(kit, face, 0, s.y + 1.25, .8, .7, { cols: 2, rows: 2 })
  }
}

function beam({ skins }: Kit, s: Place) {
  const f = s.frame
  f.block(skins.cast, 0, s.y + s.h / 2 + .04, 0, s.w, s.h - .08, s.d, { ground: [s.y, s.y], eaves: s.y + s.h + .3, shift: 1 }, 'b')
  for (const u of [-.36, .36]) f.box(skins.plank, u * s.w, s.y + .045, 0, .2, .09, s.d + .1, { tint: wood[1] })
}

// A desk with dials and switches that slopes towards the operator.
function desk({ fabric, skins }: Kit, s: Place) {
  const f = s.frame, h = s.h
  const low = h * .8, back = -s.d / 2, front = s.d / 2
  f.block(s.metal, 0, s.y + low / 2, 0, s.w - .06, low, s.d - .08, { tint: s.coat, ground: [s.y, s.y] }, 'tb')
  // The slanted plate, the upright behind it and both ends.
  const [y0, y1] = [s.y + low, s.y + h]
  fabric.quad(s.metal, f.at(-s.w / 2, y0, front), f.at(s.w / 2, y0, front), f.at(-s.w / 2, y1, -.02), f.at(s.w / 2, y1, -.02),
    { tint: s.coat })
  f.block(s.metal, 0, (y0 + y1) / 2, back / 2 - .01, s.w, y1 - y0, -back - .02, { tint: s.coat }, 'b')
  for (const side of [-1, 1]) {
    const [p, q, r] = [f.at(side * s.w / 2, y0, front), f.at(side * s.w / 2, y0, -.02), f.at(side * s.w / 2, y1, -.02)]
    if (side > 0) fabric.quad(s.metal, p, q, r, r, { tint: s.coat })
    else fabric.quad(s.metal, q, p, r, r, { tint: s.coat })
  }
  const tilt = Math.atan2(front + .02, y1 - y0), count = Math.round(s.w / .42)
  for (let i = 0; i < count; i++) {
    const u = -s.w / 2 + s.w * (i + .5) / count
    const t = i % 3 === 1 ? .5 : .62
    const at = [u, y0 + (y1 - y0) * t, front + (-.02 - front) * t] as const
    fabric.lathe(skins.glaze, f.place(at[0], at[1], at[2], Math.PI / 2 - tilt), [[.09, 0], [.09, .02], [0, .02]], 18,
      { tint: 0xe9e8dc, cast: false })
    f.box(skins.iron, at[0] + .01, at[1] + .022 * Math.sin(tilt), at[2] + .022 * Math.cos(tilt), .008, .004, .07,
      { tint: dark, cast: false }, 0, 0)
    const low = [u, y0 + (y1 - y0) * .22, front + (-.02 - front) * .22] as const
    for (const k of [-1, 0, 1])
      fabric.lathe(skins.glaze, f.place(low[0] + k * .09, low[1], low[2], Math.PI / 2 - tilt), [[.02, 0], [.02, .025], [0, .03]], 8,
      { tint: [0x7c2e22, 0xd8b26a, 0x4d7a5c][(i + k + 3) % 3]!, cast: false })
  }
  f.box(skins.iron, 0, s.y + .04, 0, s.w - .1, .08, s.d - .12, { tint: dark })
}

function telly({ fabric, skins }: Kit, s: Place) {
  const { cupboard, inset } = television
  const f = s.frame
  f.block(skins.plank, 0, s.y + cupboard / 2, 0, s.w - .02, cupboard, s.d - .02, { tint: wood[1], turn: false }, 'b')
  for (const u of [-.25, .25])
    f.box(skins.plank, u * s.w, s.y + cupboard / 2, s.d / 2 - .005, s.w / 2 - .08, cupboard - .12, .03, { tint: wood[0] })
  const [w, h, d] = [s.w - 2 * inset, s.h - cupboard, s.d - 2 * inset]
  f.block(skins.plank, 0, s.y + cupboard + h / 2, 0, w, h, d, { tint: 0xb89c80 }, 'b')
  f.box(skins.glaze, -w * .1, s.y + cupboard + h / 2, d / 2 + .004, w * .66, h - .12, .02, { tint: 0x1d2424 })
  for (const y of [.66, .5])
    fabric.lathe(skins.iron, f.place(w * .36, s.y + cupboard + h * y, d / 2, Math.PI / 2), [[.03, 0], [.03, .025], [0, .025]], 10,
      { tint: 0xc9c5b9, cast: false })
  for (let k = 0; k < 4; k++)
    f.box(skins.iron, w * .36, s.y + cupboard + h * .16 + k * .025, d / 2 + .004, .1, .01, .01, { tint: dark, cast: false })
}

// A washing machine with two tubs under a lid.
function washer({ fabric, skins }: Kit, s: Place) {
  const f = s.frame, white = { tint: 0xf1f0e8 }
  f.block(s.metal, 0, s.y + s.h * .46, 0, s.w - .03, s.h * .92 - .02, s.d - .03, white, 'b')
  f.box(s.metal, 0, s.y + .05, 0, s.w - .06, .1, s.d - .06, { tint: dark })
  f.box(s.metal, 0, s.y + s.h * .92, 0, s.w, .03, s.d, { tint: s.edge })
  for (const u of [-.21, .29]) f.box(s.metal, u * s.w, s.y + s.h * .945, .05, s.w * (u < 0 ? .5 : .36), .025, s.d * .74, { tint: s.coat })
  f.box(s.metal, 0, s.y + s.h * .96, -s.d / 2 + .09, s.w - .02, s.h * .08, .16, { tint: s.edge })
  for (const u of [-.3, 0, .3])
    fabric.lathe(skins.glaze, f.place(u * s.w, s.y + s.h * .96, -s.d / 2 + .17, Math.PI / 2), [[.034, 0], [.03, .025], [0, .025]], 12,
      { tint: 0xe9e8dc, cast: false })
  fabric.rod(skins.iron, f.at(s.w / 2 + .01, s.y + .18, s.d * .2), f.at(s.w / 2 + .03, s.y + s.h * .8, s.d * .2), .02,
    { tint: 0x8d9497, cast: false }, 8)
}

// A bench with a vice and drawers.
function bench({ fabric, skins }: Kit, s: Place) {
  const f = new Frame(fabric, s.x, s.z, [1, 0]), [w, d] = [s.d, s.w]
  f.block(skins.plank, 0, s.y + s.h - .04, 0, w, .08, d, { tint: wood[2], grain: 11 })
  f.block(s.metal, 0, s.y + (s.h - .08) / 2, 0, w - .08, s.h - .08, d - .08, { tint: s.coat }, 'tb')
  for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) {
    const u = -w / 2 + .06 + (w - .12) * (i + .5) / 4, y = s.y + .15 + .22 * k
    f.box(s.metal, u, y + .08, d / 2 - .035, (w - .12) / 4 - .03, .19, .02, { tint: s.coat })
    f.box(skins.iron, u, y + .1, d / 2 - .015, .12, .02, .02, { tint: dark, cast: false })
  }
  const vice = { tint: 0x5b7468 }, u = w * .3
  f.box(s.metal, u, s.y + s.h + .06, d / 2 - .16, .16, .12, .24, vice)
  for (const o of [.0, -.1]) f.box(s.metal, u, s.y + s.h + .14, d / 2 - .06 + o, .2, .08, .035, vice)
  fabric.rod(skins.iron, f.at(u, s.y + s.h + .07, d / 2 - .04), f.at(u, s.y + s.h + .07, d / 2 + .1), .014, { tint: steel, cast: false }, 7)
  fabric.rod(skins.iron, f.at(u - .1, s.y + s.h + .07, d / 2 + .08), f.at(u + .1, s.y + s.h + .07, d / 2 + .08), .008,
    { tint: steel, cast: false }, 6)
}

function board({ skins }: Kit, s: Place) {
  s.frame.block(skins.oak, 0, s.y + s.h / 2, 0, s.w, s.h, s.d, { tint: 0xd2c4ae })
  for (const u of [-.46, -.15, .15, .46]) for (const o of [1, -1])
    s.frame.box(s.metal, u * s.w, s.y + s.h / 2, o * (s.d / 2 + .012), .06, s.h, .03, { tint: s.edge })
}

function table({ skins }: Kit, s: Place) {
  const f = s.frame
  f.block(skins.plank, 0, s.y + s.h - .025, 0, s.w, .05, s.d, { tint: wood[2], grain: 11, turn: s.d > s.w })
  for (const u of [-1, 1]) for (const o of [-1, 1])
    f.box(s.metal, u * (s.w / 2 - .085), s.y + s.h / 2 - .03, o * (s.d / 2 - .085), .05, s.h - .05, .05, { tint: s.edge })
  for (const o of [-1, 1]) f.box(s.metal, 0, s.y + s.h - .09, o * (s.d / 2 - .085), s.w - .2, .07, .035, { tint: s.edge })
}

// Two beds, one above the other, with blankets folded at the foot.
function beds({ fabric, skins }: Kit, s: Place) {
  const { between, pick } = choices(s.x, s.z)
  const f = s.frame, [w, d] = [s.w / 2 - bunk.post / 2, s.d / 2 - bunk.post / 2]
  for (const u of [-w, w]) {
    for (const o of [-d, d]) fabric.rod(s.metal, f.at(u, s.y, o), f.at(u, s.y + bunk.top, o), .021, { tint: s.edge }, 8)
    for (const y of [.75, 1.6, bunk.top]) fabric.rod(s.metal, f.at(u, s.y + y, -d), f.at(u, s.y + y, d), .015, { tint: s.edge }, 6)
  }
  for (const [y0, y1] of [bunk.low, bunk.high]) {
    for (const o of [-d, d]) f.box(s.metal, 0, s.y + y0 + .02, o, 2 * w, .05, .03, { tint: s.edge })
    f.box(skins.cloth, 0, s.y + (y0 + y1) / 2 + .02, 0, 2 * w - .06, y1 - y0 - .04, 2 * d - .04, { tint: 0xd9d6c8, step: .45 })
    f.box(skins.cloth, -w + .26, s.y + y1 + .045, 0, .4, .1, .56, { tint: chalk }, 0, between(-.05, .05))
    f.box(skins.cloth, w - .3, s.y + y1 + .06, 0, .42, .13, .5, { tint: pick([0x7e8f86, 0x8d8573, 0x6f7f8c]) })
  }
}

const drawings: Partial<Record<PropKind, (kit: Kit, s: Place) => void>> = {
  case: cases, precast, runner: turbine, drum: barrel, segment, pots: porcelain, sleepers, cabinet, counter, locker, planter, kiosk, beam,
  console: desk, television: telly, leaning: board, table, bunk: beds, washer, bench,
  transformer: (kit, s) => transformer(kit, new Vector3(s.x, s.y, s.z), s.yaw, s.h),
}

export function goods(kit: Kit) {
  for (const { kind, solid, models = [] } of props) {
    const s = spotOf(solid), room = roomAt(s.x, s.y + .1, s.z)
    const [metal, coat, edge] = room ? [kit.skins.steel, room.steel, room.frame] : [kit.skins.machine, paintwork, green]
    drawings[kind]?.(kit, { ...s, metal, coat, edge, frame: new Frame(kit.fabric, s.x, s.z, [Math.sin(s.yaw), Math.cos(s.yaw)]) })
    for (const { name, x, y, z, yaw, scale } of models) {
      if (name !== 'Carton') kit.put(name, x, y, z, yaw, scale)
      // Cartons come in twos, one on the other.
      else for (const i of [0, 1]) kit.put(name, x, y + i * .335, z, yaw + .1 * i, [1.24, .98, .84], { tint: i ? 0xffffff : 0xe9dccb })
    }
  }
}
