import { CatmullRomCurve3, Matrix4, SphereGeometry, TubeGeometry, Vector3 } from 'three'
import { Frame, type Paint } from '../fabric.ts'
import type { Solid } from '../geometry.ts'
import { climbs } from '../ladders.ts'
import { moulding, type Edge } from '../outlines.ts'
import { railing, turned, type Kit } from './details.ts'
import { groundAt } from './faces.ts'
import { chalk, dado, dark, frame as green, ochre, sill, type Finish } from './finishes.ts'
import { arches, climb, frame, gate, guard, hatch, parapets, plates as decking, rails, slats, trough, vault } from './layout.ts'
import { hall, mx, mz, scale, yard } from './plan.ts'

// The four sides of a solid from left to right, seen from outside.
export function sides({ x0, z0, x1, z1 }: Pick<Solid, 'x0' | 'z0' | 'x1' | 'z1'>): readonly Edge[] {
  return [
    { a: [x0, z1], b: [x1, z1], normal: [0, 1] }, { a: [x1, z1], b: [x1, z0], normal: [1, 0] },
    { a: [x1, z0], b: [x0, z0], normal: [0, -1] }, { a: [x0, z0], b: [x0, z1], normal: [-1, 0] },
  ]
}
const lengthOf = ({ a, b }: Edge) => Math.hypot(b[0] - a[0], b[1] - a[1])

// A free-standing wall down to the ground on each side, with a cap.
function parapet({ fabric, skins }: Kit, s: Solid, finish: Finish, tint: number, cap: number, i: number) {
  for (const e of sides(s)) {
    const f = new Frame(fabric, ...e.a, e.normal), length = lengthOf(e)
    const low = [.05, length - .05].map(u => {
      const p = f.at(u, 0, .06)
      return Math.max(s.bottom, groundAt(p.x, p.z, s.top - .2)) - .01
    }) as [number, number]
    if (Math.min(...low) > s.top - .1) continue
    fabric.quad(skins[finish], f.at(0, low[0], -.004), f.at(length, low[1], -.004), f.at(0, s.top, -.004), f.at(length, s.top, -.004),
      { tint, ground: low, eaves: s.top + .05 })
  }
  // Seen from below where it stands out over a wall.
  if (sides(s).some(e => {
    const p = new Frame(fabric, ...e.a, e.normal).at(lengthOf(e) / 2, 0, .06)
    return groundAt(p.x, p.z, s.top - .2) < s.bottom - .05
  })) {
    const under = (x: number, z: number) => new Vector3(x, s.bottom - .01, z)
    fabric.quad(skins[finish], under(s.x0, s.z0), under(s.x1, s.z0), under(s.x0, s.z1), under(s.x1, s.z1), { tint, grain: 6 })
  }

  // Caps that meet differ by a hair in height and in depth.
  const lift = .05 + .004 * (i % 3), out = cap + .004 * (i % 3)
  moulding(fabric, skins.cast, sides(s), true, [[-.01, s.top + .02 - lift], [out, s.top + .02 - lift], [out, s.top + lift],
    [-Math.min(s.x1 - s.x0, s.z1 - s.z0) / 2, s.top + lift]],
    { tint: sill, grain: 6 })
}

// Steel plates between posts: they stop bullets as they look.
function plates(kit: Kit, s: Solid, i: number) {
  const { fabric, skins } = kit
  const long = [...sides(s)].sort((p, q) => lengthOf(q) - lengthOf(p))
  const deep = Math.min(s.x1 - s.x0, s.z1 - s.z0)
  for (const [k, e] of long.entries()) {
    const f = new Frame(fabric, ...e.a, e.normal), length = lengthOf(e)
    f.sheet(skins.machine, 0, s.bottom, length, s.top - .06, -.012, { tint: 0xe9efe9 })
    if (k > 1) continue
    const count = Math.max(1, Math.round(length / 1.3))
    for (let k = 0; k <= count; k++)
      f.box(skins.machine, .04 + (length - .08) * k / count, (s.bottom + s.top) / 2 - .02, -.02, .07, s.top - s.bottom - .06, .06,
        { tint: green })
  }
  const f = new Frame(fabric, ...long[0]!.a, long[0]!.normal), length = lengthOf(long[0]!)
  f.box(skins.machine, length / 2, s.top - .035 + .003 * (i % 3), -deep / 2, length + .03, .07, deep + .02, { tint: green })
}

function aqueduct(kit: Kit) {
  const { fabric, skins } = kit
  const [x0, x1] = [mx(arches.x0), mx(arches.x1)]
  const pieces = 18
  for (const [z0, z1] of arches.spans) {
    const centre = mz((z0 + z1) / 2), radius = (z1 - z0) / 2 * scale
    const curve = (k: number) => {
      const angle = Math.PI * k / pieces
      return { z: centre - radius * Math.cos(angle), y: arches.spring + radius * Math.sin(angle) }
    }
    for (let k = 0; k < pieces; k++) {
      const [p, q] = [curve(k), curve(k + 1)]
      // The two faces above the curve, and the curve itself seen from below.
      const at = (x: number, { z, y }: { z: number, y: number }) => new Vector3(x, y, z)
      const top = (x: number, z: number) => new Vector3(x, arches.top, z)
      const paint: Paint = { eaves: arches.top, ground: [yard, yard] }
      fabric.quad(skins.board, at(x0, p), at(x0, q), top(x0, p.z), top(x0, q.z), paint)
      fabric.quad(skins.board, at(x1, q), at(x1, p), top(x1, q.z), top(x1, p.z), paint)
      fabric.quad(skins.cast, at(x1, p), at(x1, q), at(x0, p), at(x0, q), { grain: 8 })
    }
    // A ring of cast stones on both faces, and a band where the arch springs.
    const stones = 15
    for (const [x, nx] of [[x0, -1], [x1, 1]] as const) {
      const f = new Frame(fabric, x, centre, [nx, 0])
      for (let k = 0; k < stones; k++) {
        const angle = Math.PI * (k + .5) / stones, r = radius + .19
        f.box(skins.cast, -r * Math.cos(angle), arches.spring + r * Math.sin(angle), .02, .38, Math.PI * (radius + .3) / stones, .12,
          { tint: k % 2 ? 0xeeeee8 : sill }, 0, -angle)
      }
    }
  }
  for (const [z0, z1] of [[92, 94], [134, 150], [190, 192]] as const) {
    const box = { x0: x0 - .001, x1: x1 + .001, z0: mz(z0), z1: mz(z1) }
    moulding(fabric, skins.cast, sides(box), true, [[-.01, arches.spring - .1], [.09, arches.spring - .1], [.09, arches.spring + .1],
      [-.01, arches.spring + .1]], { tint: sill })
    moulding(fabric, skins.rough, sides(box), true, [[-.01, yard], [.07, yard], [.07, yard + .42], [-.01, yard + .46]],
      { ground: [yard, yard] })
  }

  // The trough on top, with ribs, and piers where it crosses the roofs.
  const { x0: tx0, x1: tx1, z0: tz0, z1: tz1, bottom, top } = trough
  const middle = [(tx0 + tx1) / 2, (tz0 + tz1) / 2] as const
  for (const e of sides(trough)) {
    const f = new Frame(fabric, ...e.a, e.normal), length = lengthOf(e)
    f.sheet(skins.board, 0, bottom, length, top, 0, { eaves: top, grain: 8 })
    if (length < 3) continue
    const count = Math.round(length / 1.25)
    for (let k = 0; k <= count; k++)
      f.box(skins.cast, .09 + (length - .18) * k / count, (bottom + top) / 2, .045, .17, top - bottom - .1, .11, { tint: 0xe6e7e0 })
  }
  const under = (x: number, z: number) => new Vector3(x, bottom, z)
  fabric.quad(skins.cast, under(tx0, tz0), under(tx1, tz0), under(tx0, tz1), under(tx1, tz1), { grain: 6 })
  moulding(fabric, skins.cast, sides(trough), true, [[-.01, bottom - .02], [.1, bottom - .02], [.1, bottom + .14], [-.01, bottom + .14]],
    { tint: sill, grain: 6 })
  moulding(fabric, skins.cast, sides(trough), true, [[-.01, top - .08], [.08, top - .08], [.08, top + .06], [-.28, top + .06]],
    { tint: sill, grain: 6 })
  fabric.box(skins.rough, middle[0], top - .22, middle[1], tx1 - tx0 - .4, .12, tz1 - tz0 - .1, { tint: 0x5d665a, cast: false, step: 3 })
  for (const [z, base] of [[36, 7.4], [66, 7.4], [84, 6.6], [206, 7.6], [232, 7.6], [256, 7.6]] as const) {
    fabric.block(skins.board, new Matrix4().makeTranslation(middle[0], (base + bottom) / 2, mz(z)), [1.5, bottom - base, .8],
      { grain: 6, eaves: bottom }, 'bt')
  }
}

// The frame of the repair stand: four corners of concrete, beams and a crane.
function repairStand(kit: Kit) {
  const { fabric, skins } = kit
  const runway = frame.beams[0]!.bottom, top = frame.beams[0]!.top
  const corners = [[102.5, 112, 1, 1], [183, 112, -1, 1], [102.5, 200, 1, -1], [183, 200, -1, -1]] as const
  for (const [cx, cz, sx, sz] of corners) {
    // The outline of an L from its outer corner, in plan units.
    const along = 19.5, deep = sz > 0 ? 22.5 : 23, thick = 4.5
    let points: [number, number][] = [[0, 0], [along, 0], [along, thick], [thick, thick], [thick, deep], [0, deep]]
    points = points.map(([x, z]) => [mx(cx + sx * x), mz(cz + sz * z)])
    if (sx * sz > 0) points.reverse()
    const edges: Edge[] = points.map((a, i) => {
      const b = points[(i + 1) % points.length]!, length = Math.hypot(b[0] - a[0], b[1] - a[1])
      return { a, b, normal: [-(b[1] - a[1]) / length, (b[0] - a[0]) / length] }
    })
    for (const e of edges) {
      const f = new Frame(fabric, ...e.a, e.normal)
      f.sheet(skins.board, 0, yard, lengthOf(e), runway, 0, { ground: [yard, yard], eaves: runway + .9 })
    }
    moulding(fabric, skins.rough, edges, true, [[-.01, yard], [.05, yard], [.05, yard + .5], [-.01, yard + .54]], { ground: [yard, yard] })
    moulding(fabric, skins.cast, edges, true, [[-.01, runway - .16], [.06, runway - .16], [.06, runway], [-.01, runway]], { tint: sill })
  }
  const [bx0, bz0, bx1, bz1] = [mx(102.5), mz(112), mx(183), mz(200)], wide = 4.5 * scale
  const outer = { x0: bx0, z0: bz0, x1: bx1, z1: bz1 }, inner = { x0: bx0 + wide, z0: bz0 + wide, x1: bx1 - wide, z1: bz1 - wide }
  const beam: Paint = { eaves: top, tint: 0xf2f3ee, grain: 9 }
  for (const e of sides(outer)) new Frame(fabric, ...e.a, e.normal).sheet(skins.cast, 0, runway, lengthOf(e), top, 0, beam)
  for (const e of sides(inner)) {
    const f = new Frame(fabric, ...e.b, [-e.normal[0], -e.normal[1]])
    f.sheet(skins.cast, 0, runway, lengthOf(e), top, 0, beam)
  }
  moulding(fabric, skins.cast, sides(outer), true, [[-wide, runway], [0, runway]], { grain: 7 })
  moulding(fabric, skins.cast, sides(outer), true, [[.05, top - .02], [.05, top + .06], [-wide - .02, top + .06]], { tint: sill, grain: 7 })

  // The travelling crane rests with its hook over the runner.
  const z = mz(128), y = top + .06
  for (const x of [mx(104.7), mx(180.8)]) {
    fabric.box(skins.rust, x, y + .05, mz(156), .09, .1, bz1 - bz0 - .3, { tint: 0xd8d2c6, step: 2 })
    fabric.box(skins.machine, x, y + .27, z, .26, .3, 2.1, { tint: green })
    for (const dz of [-.8, .8])
      fabric.lathe(skins.iron, turned(new Vector3(x, y + .19, z + dz), 0, 0, Math.PI / 2), [[0, -.06], [.16, -.06], [.16, -.06], [.16, .06],
        [.16, .06], [0, .06]], 16, { tint: dark })
  }
  const span = mx(180.8) - mx(104.7), cx = (mx(180.8) + mx(104.7)) / 2
  for (const dz of [-.42, .42]) {
    fabric.block(skins.machine, new Matrix4().makeTranslation(cx, y + .56, z + dz), [span + .3, .46, .05], { tint: 0xf0f4ee, grain: 9 })
    for (const dy of [.33, .8]) fabric.box(skins.machine, cx, y + dy, z + dz, span + .3, .045, .22, { tint: 0xf0f4ee })
  }
  const hx = mx(118.5)
  fabric.box(skins.machine, hx, y + .98, z, .8, .34, 1.1, { tint: green })
  fabric.rod(skins.rust, new Vector3(hx - .32, y + 1.16, z), new Vector3(hx + .32, y + 1.16, z), .15, { tint: 0xcac6bc }, 14)
  for (const dx of [-.07, .07])
    fabric.rod(skins.iron, new Vector3(hx + dx, y + .9, z), new Vector3(hx + dx, 4.75, z), .011, { tint: dark }, 5)
  fabric.box(skins.machine, hx, 4.62, z, .3, .34, .16, { tint: 0xd9b36a })
  // The hook: a shank that swings into three quarters of a ring, with a round tip.
  const bend = Array.from({ length: 10 }, (_, i) => .75 + .47 * i).map(t => new Vector3(.12 * Math.sin(t), .12 * Math.cos(t), 0))
  const curve = new CatmullRomCurve3([new Vector3(0, .24, 0), new Vector3(.01, .18, 0), ...bend])
  const place = new Matrix4().makeTranslation(hx, 4.24, z)
  fabric.add(skins.iron, new TubeGeometry(curve, 30, .027, 8), place, { tint: 0x3a4043 })
  fabric.add(skins.iron, new SphereGeometry(.027, 8, 6), place.clone().multiply(new Matrix4().setPosition(bend.at(-1)!)),
    { tint: 0x3a4043 })
}

function platform(kit: Kit) {
  const { fabric, skins } = kit
  // Steel beams carry the platform out of the wall.
  for (const s of decking) {
    const [w, d] = [s.x1 - s.x0, s.z1 - s.z0]
    const f = sides(s)
    for (const e of f)
      new Frame(fabric, ...e.a, e.normal).box(skins.machine, lengthOf(e) / 2, s.top - .135, -.028, lengthOf(e) + .01, .25, .07,
        { tint: green })
    if (w < 3) continue
    const count = Math.round(d / 1.2)
    for (let i = 0; i <= count; i++)
      fabric.box(skins.machine, (s.x0 + s.x1) / 2, s.bottom - .12, s.z0 + .1 + (d - .2) * i / count, w - .1, .22, .1, { tint: green })
  }
  // The hatch lies between two of them, and two short ones close its frame.
  const under = hall - .25
  for (const x of [hatch.x0 - .05, hatch.x1 + .05])
    fabric.box(skins.machine, x, under - .12, (hatch.z0 + hatch.z1) / 2, .1, .22, hatch.z1 - hatch.z0 + .1, { tint: green })
  for (const e of sides(hatch)) new Frame(fabric, ...e.b, [-e.normal[0], -e.normal[1]])
    .box(skins.machine, lengthOf(e) / 2, hall - .121, -.02, lengthOf(e), .25, .05, { tint: green })
  railing(kit, guard.map(([x, z]) => new Vector3(mx(x), hall, mz(z))), 1, 1.2, ochre)
  climbs(fabric, skins.steel, climb, ochre, { free: true })
  // Slats on a light frame throw stripes of shade.
  for (const s of slats)
    fabric.box(skins.tin, (s.x0 + s.x1) / 2, (s.bottom + s.top) / 2, (s.z0 + s.z1) / 2, s.x1 - s.x0, s.top - s.bottom, s.z1 - s.z0,
      { tint: 0xe8ede8 })
  const y = slats[0]!.bottom
  for (const x of [557.6, 580, 599]) {
    const south = x < 590 ? 659 : 641
    fabric.box(skins.machine, mx(x), y - .06, mz((590 + south) / 2), .08, .12, (south - 590) * scale, { tint: green })
  }
  for (const [x, z] of [[557.6, 603], [557.6, 630], [557.6, 658], [578, 590], [562, 590]] as const)
    fabric.rod(skins.machine, new Vector3(mx(x), hall, mz(z)), new Vector3(mx(x), y - .1, mz(z)), .045, { tint: green }, 8)
}

// The shell over the generator hall, with ribs, and its two end walls.
function shell(kit: Kit) {
  const { fabric, skins } = kit
  const { x0, x1, z0, z1, spring, rise } = vault
  const pieces = 20
  const curve = (t: number, lift = 0) => ({ z: mz(z0 + (z1 - z0) * t), y: spring + lift + rise * (1 - (2 * t - 1) ** 2) })
  const [wx, ex] = [mx(x0), mx(x1)]
  for (let i = 0; i < pieces; i++) {
    const [p, q] = [curve(i / pieces), curve((i + 1) / pieces)]
    const at = (x: number, { z, y }: { z: number, y: number }, lift = 0) => new Vector3(x, y + lift, z)
    fabric.quad(skins.plaster, at(wx, p), at(ex, p), at(wx, q), at(ex, q), { tint: chalk, grain: 7 })
    fabric.quad(skins.cast, at(wx - .5, q, .26), at(ex + .3, q, .26), at(wx - .5, p, .26), at(ex + .3, p, .26), { grain: 3 })
    // Ribs every four metres.
    for (let k = 0; k <= 5; k++) {
      const x = wx + .5 + (ex - wx - 1) * k / 5
      const [a, b] = [at(x, p, -.1), at(x, q, -.1)]
      const way = b.clone().sub(a), length = way.length()
      fabric.box(skins.plaster, x, (a.y + b.y) / 2, (a.z + b.z) / 2, .32, .26, length + .05, { tint: chalk, step: 1 }, 0,
        -Math.atan2(way.y, way.z))
    }
    // The gables above the walls, inside and outside.
    for (const [x, nx, lift] of [[wx + .3, 1, 0], [wx - .2, -1, .26], [ex - .3, -1, 0], [ex + .1, 1, .26]] as const) {
      const base = lift ? 11.4 : spring - .1
      const [m, n] = nx > 0 ? [q, p] : [p, q]
      if (Math.max(m.y, n.y) + lift < base + .02) continue
      const low = (o: { z: number, y: number }) => new Vector3(x, Math.min(base, o.y + lift), o.z)
      fabric.quad(skins[lift ? 'cast' : 'plaster'], low(m), low(n), at(x, m, lift), at(x, n, lift),
        { grain: lift ? 5 : 8, tint: lift ? 0xffffff : chalk, eaves: lift ? 12.6 : undefined })
    }
  }
}

// The gate that shuts the defenders' road.
function roadGate(kit: Kit) {
  const { fabric, skins } = kit
  const f = new Frame(fabric, gate.x1, gate.z1, [1, 0]), length = gate.z1 - gate.z0
  f.sheet(skins.gate, 0, gate.bottom, length, gate.top, 0, { tint: 0xe8eee8 })
  for (let i = 0; i <= 8; i++)
    f.box(skins.machine, .06 + (length - .12) * i / 8, (gate.bottom + gate.top) / 2, .05, i % 4 ? .07 : .14, gate.top - gate.bottom, .1,
      { tint: green })
  for (const y of [.2, 1.5, 2.9, 4.25]) f.box(skins.machine, length / 2, y, .045, length, .1, .08, { tint: green })
}

export function structures(kit: Kit) {
  aqueduct(kit)
  repairStand(kit)
  platform(kit)
  shell(kit)
  roadGate(kit)
  for (const [i, s] of parapets.entries()) parapet(kit, s, i === 3 ? 'cast' : 'board', 0xffffff, .05, i)
  for (const [i, s] of rails.entries()) {
    if (i > 1) plates(kit, s, i)
    else parapet(kit, s, i ? 'plaster' : 'board', i ? dado : 0xffffff, .04, i)
  }
}
