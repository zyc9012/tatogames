import { Matrix4, Vector3 } from 'three'
import { filled } from '../../simulation/collision.ts'
import { choices } from '../choices.ts'
import { Frame } from '../fabric.ts'
import type { Solid } from '../geometry.ts'
import { climbs } from '../ladders.ts'
import { moulding } from '../outlines.ts'
import { bolts, girder, lengthOf, railing, sides, timber, type Kit } from './details.ts'
import { groundAt } from './faces.ts'
import { beam, dark, ochre } from './finishes.ts'
import {
  bridge, fences, fenceHeight, galleries, gateway, hatches, ladders, lintels, railing as height, rails, skirts, solids, thick, walkwayPosts,
} from './layout.ts'
import { bottom, gallery, head, landing, lanes, mx, mz, pit, ring, scale, yard } from './plan.ts'

const p3 = (x: number, y: number, z: number) => new Vector3(x, y, z)
const at = (x: number, y: number, z: number) => p3(mx(x), y, mz(z))

// ---------------------------------------------------------------- walkways

// Posts carry the walkways, with braces up to the beams along both edges.
function post(kit: Kit, x: number, z: number, along: 'x' | 'z', ways: readonly (1 | -1)[], base = yard, top = gallery - thick - .2) {
  timber(kit, at(x, base, z), at(x, top, z), .2, .2)
  kit.fabric.box(kit.skins.cast, mx(x), base + .06, mz(z), .34, .12, .34, { tint: 0xc4c1b8 })
  for (const w of ways) {
    const [dx, dz] = along === 'x' ? [w, 0] : [0, w]
    const p = at(x, 0, z)
    timber(kit, p3(p.x + dx * .06, top - .72, p.z + dz * .06), p3(p.x + dx * .72, top - .03, p.z + dz * .72), .11, .13)
  }
}

function walkways(kit: Kit) {
  const { fabric, skins } = kit
  const under = gallery - thick
  // Beams along the edges that show, and joists between them.
  const edges: readonly (readonly [x0: number, z0: number, x1: number, z1: number])[] = [
    [399, 344.4, 476, 344.4], [404.4, 345, 404.4, 405.5], [470.6, 345, 470.6, 423], [420.4, 407, 420.4, 438.3], [399, 438, 420.4, 438],
    [516, 340, 516, 371], [489.9, 354, 489.9, 362], [496.9, 354, 496.9, 362], [383.6, 382, 383.6, 426], [383.6, 425.5, 397, 425.5],
    [390, 399.5, 390, 407], [395.8, 399.5, 395.8, 407],
  ]
  for (const [x0, z0, x1, z1] of edges) timber(kit, at(x0, under - .1, z0), at(x1, under - .1, z1), .17, .2)
  const across: readonly (readonly [x0: number, z0: number, x1: number, z1: number, count: number])[] = [
    [399, 347, 404, 404, 10], [471, 347, 476, 421, 13], [384, 384, 397, 424, 9],
  ]
  for (const [x0, z0, x1, z1, count] of across) for (let i = 0; i < count; i++) {
    const z = z0 + (z1 - z0) * (i + .5) / count
    // The hatch of the ladder stays free.
    if (x0 === 384 && z > hatches.platform.z0 - 1 && z < hatches.platform.z1 + 1) continue
    timber(kit, at(x0, under - .075, z), at(x1, under - .075, z), .1, .15)
  }
  for (let i = 0; i < 9; i++) {
    const x = 482 + 34 * i / 8
    const cut = x > hatches.gallery.x0 - 1 && x < hatches.gallery.x1 + 1
    for (const [z0, z1] of cut ? [[340, 353.8], [362.2, 371]] as const : [[340, 371]] as const)
      timber(kit, at(x, under - .075, z0), at(x, under - .075, z1), .1, .15)
  }
  for (const [x, z, along, ways] of walkwayPosts) post(kit, x, z, along, ways)

  // Boards close the edges of the planks wherever nothing stands against them.
  for (const s of [...galleries, bridge]) for (const e of sides(s)) {
    const f = new Frame(fabric, ...e.a, e.normal), length = lengthOf(e), y = (s.bottom + s.top) / 2, step = .05
    let from: number | undefined
    for (let u = step / 2; u < length + step; u += step) {
      if (u < length && !filled(solids, f.at(u, y, .04))) from ??= u - step / 2
      else if (from !== undefined) {
        const to = Math.min(length, u - step / 2)
        f.box(skins.timber, (from + to) / 2, y, .012, to - from + .02, s.top - s.bottom + .012, .03, { tint: beam, step: 2 })
        from = undefined
      }
    }
  }

  // The bench over the doors of the chamber hangs on two beams.
  for (const z of [407, 422]) girder(kit, at(464, ring - .32, z), at(473, ring - .32, z), .16, .22)
  fabric.box(skins.timber, mx(464.3), ring - .1, mz(414.5), .1, .22, (bridge.z1 - bridge.z0) + .02, { tint: beam })
}

// Rails of ochre tube. The sides of the well climb with the lanes, so there
// the pieces of the plan become one slanted rail.
function guards(kit: Kit) {
  const well: Solid[] = []
  for (const s of rails) {
    const alongX = s.x1 - s.x0 > s.z1 - s.z0, x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2
    if (s.top - s.bottom > height + .1) {
      well.push(s)
      continue
    }
    const [a, b] = alongX ? [p3(s.x0 + .15, s.bottom, z), p3(s.x1 - .15, s.bottom, z)]
      : [p3(x, s.bottom, s.z0 + .15), p3(x, s.bottom, s.z1 - .15)]
    railing(kit, [a, b], height + .06)
    // A board along the foot keeps tools from falling.
    if (s.bottom !== yard)
      kit.fabric.box(kit.skins.steel, (a.x + b.x) / 2, s.bottom + .06, (a.z + b.z) / 2, alongX ? a.distanceTo(b) : .025, .12,
        alongX ? .025 : a.distanceTo(b), { tint: ochre, cast: false, step: 2 })
  }
  for (const x of [424, 452]) {
    const own = well.filter(s => Math.abs((s.x0 + s.x1) / 2 - mx(x)) < .1)
    const [z0, z1] = [Math.min(...own.map(s => s.z0)) + .2, Math.max(...own.map(s => s.z1)) - .2]
    const on = (z: number) => p3(mx(x), landing + (yard - landing) * (z - mz(245)) / (mz(293) - mz(245)), z)
    railing(kit, [on(z0), on(z1)], height + .06, 1.5)
  }
}

// ---------------------------------------------------------------- openings

// Jambs and a head of timber frame every opening in the walls.
function casings({ fabric, skins }: Kit) {
  for (const s of lintels) {
    const alongX = s.x1 - s.x0 > s.z1 - s.z0, deep = alongX ? s.z1 - s.z0 : s.x1 - s.x0
    // The way to the gallery has no frame, and the porch is open to the hall.
    if (s.bottom > 5 || deep > 1.5) continue
    const [x, z] = [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2], wide = alongX ? s.x1 - s.x0 : s.z1 - s.z0
    const base = Math.max(groundAt(x, z, s.bottom - .5), landing)
    for (const n of [-1, 1]) {
      const f = alongX ? new Frame(fabric, x, z + n * deep / 2, [0, n]) : new Frame(fabric, x + n * deep / 2, z, [n, 0])
      for (const u of [-1, 1])
        f.box(skins.timber, u * (wide / 2 + .06), (base + s.bottom) / 2 + .06, .035, .15, s.bottom - base + .13, .09, { tint: beam })
      f.box(skins.timber, 0, s.bottom + .075, .042, wide + .4, .16, .1, { tint: beam })
    }
    // The faces inside the wall are covered with boards.
    const f = alongX ? new Frame(fabric, x, z, [0, 1]) : new Frame(fabric, x, z, [1, 0])
    for (const u of [-1, 1])
      f.box(skins.timber, u * (wide / 2 - .012), (base + s.bottom) / 2, 0, .03, s.bottom - base, deep - .01, { tint: 0xbdab95 })
    f.box(skins.timber, 0, s.bottom - .012, 0, wide, .03, deep - .01, { tint: 0xbdab95 })
  }
}

// The iron door of the settling room, whose halves have rolled to both sides.
function ironDoor(kit: Kit) {
  const { fabric, skins } = kit, f = new Frame(fabric, mx(397), mz(445.5), [-1, 0]), half = 4.5 * scale, wide = 1.12, tall = 2.42
  for (const side of [-1, 1]) {
    const leaf = f.shifted(.1, side * (half + wide / 2 + .1)), rows: Vector3[] = []
    leaf.box(skins.rust, 0, tall / 2 + .05, 0, wide, tall, .05, { tint: 0xb9aca1 })
    for (const v of [-1.05, 0, 1.05]) {
      leaf.box(skins.rust, 0, tall / 2 + .05 + v, .034, wide - .02, .13, .02, { tint: 0x9c8f85 })
      for (let i = 0; i < 6; i++) rows.push(leaf.at(-wide / 2 + .1 + (wide - .2) * i / 5, tall / 2 + .05 + v, .044))
    }
    for (const s of [-1, 1]) leaf.box(skins.rust, s * (wide / 2 - .07), tall / 2 + .05, .032, .13, tall - .02, .02, { tint: 0x9c8f85 })
    bolts(kit, rows, leaf.out, .02, 0x6b615a)
    for (const s of [-1, 1]) leaf.box(skins.rust, s * wide * .32, tall + .12, .03, .09, .26, .03, { tint: 0x6f665f })
    leaf.box(skins.iron, -side * (wide / 2 - .16), 1.15, .07, .04, .36, .04, { tint: dark })
  }
  f.box(skins.rust, 0, tall + .2, .1, 2 * (half + wide) + .5, .12, .05, { tint: 0x857b73 })
}

// Both leaves of the double doors stand open against the salt.
function doubleDoors(kit: Kit) {
  const { fabric, skins } = kit
  for (const [z, s] of [[408, -1], [420, 1]] as const) {
    const f = new Frame(fabric, mx(482) + .02, mz(z), [0, -s]), wide = 5.6 * scale
    const g = new Frame(fabric, mx(482) + .07, mz(z) + s * wide / 2, [1, 0])
    g.box(skins.timber, 0, pit + 1.06, 0, wide, 2.1, .06, { tint: 0xc9b79f })
    for (const y of [.35, 1.06, 1.78]) g.box(skins.rust, 0, pit + y, .036, wide - .04, .11, .014, { tint: 0x8b8078 })
    g.box(skins.iron, s * -(wide / 2 - .14), pit + 1.05, .06, .03, .3, .035, { tint: dark })
    f.box(skins.timber, 0, pit + 1.1, .06, .12, 2.24, .16, { tint: beam })
  }
  fabric.box(skins.timber, mx(481), pit + 2.28, mz(414), 2 * scale + .1, .22, 12 * scale + .3, { tint: beam })
}

// ---------------------------------------------------------------- outside

// Boards between posts of concrete close the yards.
function fence({ fabric, skins }: Kit) {
  for (const { run, base } of fences) {
    const { between } = choices(run[0]![0], run[0]![1]), end = run.at(-1)!
    const goesOn = fences.some(o => o.run[0]![0] === end[0] && o.run[0]![1] === end[1])
    for (const [i, b] of run.slice(1).entries()) {
      const a = run[i]!, length = Math.hypot(b[0] - a[0], b[1] - a[1]) * scale
      const [ux, uz] = [(b[0] - a[0]) * scale / length, (b[1] - a[1]) * scale / length]
      // Seen from the yard, a run goes from right to left.
      const f = new Frame(fabric, mx(a[0]), mz(a[1]), [uz, -ux])
      const foot = Math.min(yard, base), top = base + fenceHeight
      const ground = [length - .1, .1].map(u => {
        const p = f.at(-u, 0, .1)
        return Math.max(foot, groundAt(p.x, p.z, top))
      }) as [number, number]
      f.sheet(skins.cast, -length, foot, 0, base + .6, .03, { tint: 0xc4c1b8, ground, eaves: top, grain: 7 })
      f.sheet(skins.grey, -length, base + .55, 0, top - .06, 0, { tint: 0xd9d2c8, ground, eaves: top, grain: 7 })
      f.box(skins.cast, -length / 2, base + .61, .01, length, .05, .1, { tint: 0xb9b6ae, step: 3, cast: false })
      f.box(skins.timber, -length / 2, top - .03 - i % 2 * .005, -.06, length + .09, .09, .22, { tint: beam, step: 3 })
      // Where two of them meet, only one sets a post.
      const count = Math.max(1, Math.round(length / 2.9)), last = goesOn && i === run.length - 2 ? count - 1 : count
      for (let k = i ? 1 : 0; k <= last; k++)
        f.box(skins.cast, -length * k / count, (foot + top) / 2 + .04, -.02, .2, top - foot + .08 + between(-.01, .01), .19,
          { tint: 0xbab7ae })
      // The outside only has to stop the light.
      fabric.quad(skins.grey, f.at(0, foot, -.2), f.at(-length, foot, -.2), f.at(0, top, -.2), f.at(-length, top, -.2),
        { tint: 0xd9d2c8, grain: 2 })
    }
  }
}

// Two piers and a beam with the crest of the works: a crystal of salt.
function gate(kit: Kit) {
  const { fabric, skins } = kit
  for (const s of gateway.slice(0, 2)) {
    for (const e of sides(s))
      new Frame(fabric, ...e.a, e.normal).sheet(skins.cast, 0, yard, lengthOf(e), s.top, 0, { ground: [yard, yard], eaves: s.top + .3 })
    moulding(fabric, skins.cast, sides(s), true, [[-.01, s.top - .22], [.08, s.top - .22], [.08, s.top], [-.01, s.top]], { tint: 0xd5d2c8 })
    moulding(fabric, skins.cast, sides(s), true, [[-.01, yard], [.06, yard], [.06, .4], [-.01, .46]], { tint: 0xb9b6ae })
    const cap = (x: number, z: number) => p3(x, s.top - .01, z)
    fabric.quad(skins.cast, cap(s.x0, s.z1), cap(s.x1, s.z1), cap(s.x0, s.z0), cap(s.x1, s.z0), { tint: 0xd5d2c8 })
  }
  const lintel = gateway[2]!, z0 = lintel.z0 - .5, z1 = lintel.z1 + .5, x = (lintel.x0 + lintel.x1) / 2
  for (const dx of [-.17, .17]) girder(kit, p3(x + dx, lintel.bottom + .17, z0), p3(x + dx, lintel.bottom + .17, z1), .14, .34, 0x9a8f85)
  for (const n of [-1, 1]) {
    const f = new Frame(fabric, x + n * .27, (z0 + z1) / 2, [n, 0])
    f.box(skins.timber, 0, lintel.bottom + .48, 0, 3.1, .66, .06, { tint: 0xbba993 })
    for (const u of [-1.05, 0, 1.05]) crystal(kit, f, u, lintel.bottom + .48, u ? .17 : .25)
    for (const u of [-1.2, 1.2]) f.box(skins.rust, u, lintel.bottom + .3, -.04, .07, .5, .05, { tint: 0x857b73 })
  }
}

// Six fields around the corner of a cube that faces the viewer.
function crystal({ fabric, skins }: Kit, f: Frame, u: number, y: number, r: number) {
  const on = (k: number, out: number) => f.at(u + r * Math.cos(Math.PI * k / 3 + Math.PI / 6),
    y + r * Math.sin(Math.PI * k / 3 + Math.PI / 6), out)
  for (const [k, tint] of [[0, 0xe4e0d5], [2, 0xb7b3a9], [4, 0x8e8b84]] as const)
    fabric.quad(skins.steel, on(k + 4, .034), on(k + 5, .034), f.at(u, y, .034), on(k, .034), { tint, grain: 20, cast: false })
}

// ---------------------------------------------------------------- the way down

// Sleepers across the lanes, and heavy timber round the well.
function lanesAndWell(kit: Kit) {
  const { fabric, skins } = kit
  for (const lane of lanes) {
    const long = lane.z1 - lane.z0, count = Math.round(long / .52), x = (lane.x0 + lane.x1) / 2
    for (let i = 0; i < count; i++) {
      const z = lane.z0 + long * (i + .5) / count, y = lane.top + lane.dz * (z - lane.z0)
      fabric.box(skins.timber, x, y + .008, z, lane.x1 - lane.x0 - .1, .05, .085, { tint: 0xc4b39c, cast: false }, 0, -Math.atan(lane.dz))
    }
  }
  const z0 = mz(head.z1), edge = beam
  fabric.box(skins.timber, mx(438), yard - .205, z0 - .02, (head.x1 - head.x0) * scale + .5, .51, .28, { tint: edge })
  for (const x of [head.x0, head.x1]) {
    const on = (z: number) => p3(mx(x), landing + (yard - landing) * (z - 245) / 48 - .03, mz(z))
    timber(kit, on(245), on(276.5), .2, .24)
  }
  for (const { x0, x1, z0, z1, bottom: low, top } of skirts)
    fabric.block(skins.timber, new Matrix4().makeTranslation((x0 + x1) / 2, (low + top) / 2, (z0 + z1) / 2), [x1 - x0, top - low, z1 - z0],
      { tint: beam, grain: 8 })
  // The landing is floored with planks laid across the way.
  for (const s of bottom.slice(0, 1))
    fabric.box(skins.timber, (s.x0 + s.x1) / 2, landing + .012, s.z1 - .06, s.x1 - s.x0 - .1, .05, .16, { tint: 0xc4b39c, cast: false })
}

// Timber edges on the benches of the chamber, whose salt would crumble.
function kerbs({ fabric, skins }: Kit) {
  const lines: readonly (readonly [x0: number, z0: number, x1: number, z1: number])[] = [
    [411.9, 367, 411.9, 446], [412, 366.9, 428, 366.9], [427.9, 341, 427.9, 366.9], [449.1, 341, 449.1, 366.9], [449, 366.9, 455, 366.9],
    [455.1, 345, 455.1, 366.9], [455, 345.1, 464, 345.1], [464.1, 345, 464.1, 406], [464.1, 423, 464.1, 446], [412, 446.1, 464, 446.1],
  ]
  for (const [i, [x0, z0, x1, z1]] of lines.entries()) {
    const alongX = z0 === z1, length = (alongX ? x1 - x0 : z1 - z0) * scale
    // Where two of them meet, one lies a hair higher.
    fabric.box(skins.timber, mx((x0 + x1) / 2), ring - .075 + i % 2 * .004, mz((z0 + z1) / 2), alongX ? length + .12 : .22, .21,
      alongX ? .22 : length + .12, { tint: 0xbfac93 })
  }
}

export function structures(kit: Kit) {
  walkways(kit)
  guards(kit)
  for (const [name, ladder] of Object.entries(ladders))
    climbs(kit.fabric, kit.skins.steel, ladder, ochre, { over: name === 'shaft' ? .06 : 1.05 })
  casings(kit)
  ironDoor(kit)
  doubleDoors(kit)
  fence(kit)
  gate(kit)
  lanesAndWell(kit)
  kerbs(kit)
}
