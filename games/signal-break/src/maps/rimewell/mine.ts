import { Vector3 } from 'three'
import { choices } from '../choices.ts'
import { Frame } from '../fabric.ts'
import { flange, girder, pipe, timber, turned, wheel, type Kit } from './details.ts'
import { groundAt, lower, type Face } from './faces.ts'
import { beam, iron, oak } from './finishes.ts'
import { minePosts } from './layout.ts'
import { crust, divide, duct, landing, mx, mz, ring, scale, shaft, tunnel } from './plan.ts'
import { lookOf } from './walls.ts'

const p3 = (x: number, y: number, z: number) => new Vector3(x, y, z)
const at = (x: number, y: number, z: number) => p3(mx(x), y, mz(z))
const up = p3(0, 1, 0)

// ---------------------------------------------------------------- the rock

const rocky = lower.filter(f => f.ceiling !== undefined && lookOf(f)[0]!.finish === 'salt')
const meets = (p: Face['a'], q: Face['a']) => Math.hypot(p[0] - q[0], p[1] - q[1]) < .02

// Corners of salt crumble. A strip of broken edge stands a little proud of
// both faces that meet there.
function corners({ fabric, skins }: Kit) {
  for (const left of rocky) for (const right of rocky) {
    if (left === right || !meets(left.b, right.a)) continue
    // Seen from outside, the wall turns away from the viewer.
    const turn = left.normal[0] * right.normal[1] - left.normal[1] * right.normal[0]
    if (turn < .3) continue
    const [y0, y1] = [Math.max(left.low[1], right.low[0]), Math.min(left.high[1], right.high[0])]
    if (y1 - y0 < .5) continue
    const [x, z] = left.b, { between } = choices(x * 3 + y0, z)
    const [l, r] = [p3(left.normal[0], 0, left.normal[1]), p3(right.normal[0], 0, right.normal[1])]
    const [alongL, alongR] = [p3(left.a[0] - x, 0, left.a[1] - z).normalize(), p3(right.b[0] - x, 0, right.b[1] - z).normalize()]
    const rows = Math.max(4, Math.round((y1 - y0) / .24)), out = l.clone().add(r).normalize()
    const shape = Array.from({ length: rows }, () => [between(.07, .24), between(.012, .06), between(.07, .24)] as const)
    fabric.sheet(skins.salt, 3, rows, (column, row, p, n) => {
      const [a, bulge, b] = shape[row]!, y = y0 + (y1 - y0) * row / (rows - 1)
      p.set(x, y, z)
      if (column === 0) p.addScaledVector(alongL, a).addScaledVector(l, .003)
      else if (column === 2) p.addScaledVector(alongR, b).addScaledVector(r, .003)
      else p.addScaledVector(out, bulge)
      n.copy(column === 0 ? l : column === 2 ? r : out)
      return [(column - 1) * .2 / skins.salt.tile, y / skins.salt.tile]
    }, { cast: false, tint: lookOf(left)[0]!.tint ?? 0xffffff })
  }
}

// Crushed salt has gathered along the foot of the walls.
function scree({ fabric, skins }: Kit) {
  for (const f of rocky) {
    const length = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1])
    if (length < .7 || Math.abs(f.low[0] - f.ground[0]) > .03 || Math.abs(f.low[1] - f.ground[1]) > .03 || f.high[0] - f.low[0] < .9)
      continue
    const g = new Frame(fabric, ...f.a, f.normal), columns = Math.max(3, Math.round(length / .42) + 1),
      { between } = choices(f.a[0] * 5, f.a[1] * 3)
    const shape = Array.from({ length: columns }, (_, i) => {
      const end = i === 0 || i === columns - 1 ? .5 : 1
      return [between(.05, .2) * end, between(.03, .15) * end] as const
    })
    fabric.sheet(skins.crust, columns, 3, (column, row, p, n) => {
      const u = length * column / (columns - 1), [out, high] = shape[column]!, base = f.low[0] + (f.low[1] - f.low[0]) * u / length
      const [o, y] = row === 0 ? [out, -.004] : row === 1 ? [out * .42, high * .55] : [-.004, high]
      p.copy(g.at(u, base + y, o))
      n.copy(g.out).multiplyScalar(high).addScaledVector(up, out).normalize()
      return [u / skins.crust.tile, row * .1]
    }, { cast: false, tint: lookOf(f)[0]!.tint ?? 0xf4f1ea })
  }
}

// ---------------------------------------------------------------- timbering

// Round props stand half in the wall and carry a cap across the way.
function set(kit: Kit, a: Vector3, b: Vector3, base: number, top: number, { left = true, right = true, r = .13, tint = 0xb9a68f } = {}) {
  const { fabric, skins } = kit, y = top - r * 1.05
  const way = b.clone().sub(a).setY(0).normalize()
  fabric.rod(skins.timber, a.clone().setY(y).addScaledVector(way, -.1), b.clone().setY(y).addScaledVector(way, .1), r, { tint }, 9)
  for (const [p, on] of [[a, left], [b, right]] as const) if (on)
    fabric.rod(skins.timber, p.clone().setY(base - .02), p.clone().setY(y), r * .95, { tint }, 9, .94)
}

function timbering(kit: Kit) {
  // The long tunnel, whose west side opens into the airway.
  for (const [z, left, right] of [[449.5, 1, 1], [463, 1, 1], [473, 1, 1], [495, 1, 1], [504, 1, 1], [514, 1, 0], [524, 1, 1]] as const)
    set(kit, at(482.5, 0, z), at(499, 0, z), tunnel, -2.6, { left: !!left, right: !!right })
  for (const [x, right] of [[506.6, 1], [518, 1], [530, 0], [543.6, 1]] as const)
    set(kit, at(x, 0, 500), at(x, 0, 525.5), tunnel, -2.6, { right: !!right })
  set(kit, at(523.8, 0, 525.4), at(541.2, 0, 525.4), tunnel, -2.6)

  // Frames of old rail in the airway.
  const tint = 0x9a8f85
  for (const x of [429.5, 446.5, 458, 469.5, 480.6]) {
    for (const z of [474.5, 491.5]) girder(kit, at(x, tunnel, z), at(x, -2.7, z), .12, .14, tint)
    girder(kit, at(x, -2.79, 474), at(x, -2.79, 492), .12, .16, tint)
  }
  for (const [x, z0, z1] of [[405.4, 474.5, 491.5], [383, 474.5, 491.5]] as const)
    girder(kit, at(x, -1.99, z0), at(x, -1.99, z1), .12, .16, tint)

  // Heavy timbers carry the floor over the haulage way and the first gallery.
  for (const z of [279, 288.5, 298.6])
    set(kit, at(424, 0, z), at(452, 0, z), landing + (ring - landing) * (z - 245) / 53, crust, { r: .15 })
  for (const z of [308, 323, 332]) timber(kit, at(412, crust - .15, z), at(466, crust - .15, z), .24, .3)
  for (const [x, z] of minePosts) timber(kit, at(x, ring, z), at(x, crust - .3, z), .24, .24)

  // Girders under the hall, clear of the two cones.
  for (const z of [346, 360, 374, 394, 409, 425, 441]) girder(kit, at(404, crust - .2, z), at(473, crust - .2, z), .2, .4, 0x8d847b)
  for (const x of [415, 463]) timber(kit, at(x, crust - .08, 340), at(x, crust - .08, 457), .16, .16)

  // The old way out, whose props lean. They stand half in its walls.
  for (const [z, lean, a, b] of [[529, .1, 523.5, 541], [536, -.16, 523, 541.5], [543.5, .08, 523.3, 542.1]] as const) {
    const top = z > 540 ? -2.4 : -2.7
    kit.fabric.rod(kit.skins.timber, at(a, top - .15 - lean * .4, z), at(b, top - .15, z), .13, { tint: 0x9a8b78 }, 8)
    kit.fabric.rod(kit.skins.timber, at(a, tunnel, z), at(a, top - .2, z).add(p3(.05, 0, lean)), .12, { tint: 0x9a8b78 }, 8)
    kit.fabric.rod(kit.skins.timber, at(b, tunnel, z), at(b, top - .2, z).add(p3(-.05, 0, lean * .6)), .12, { tint: 0x9a8b78 }, 8)
  }
}

// Planks laid end to end keep boots out of the brine.
function duckboards({ fabric, skins }: Kit) {
  const { between, pick } = choices(490, 448), tones = [0xc4b299, 0xb3a188, 0xd1c0a7]
  const lay = (x: number, z: number, along: 'x' | 'z') => {
    const y = groundAt(mx(x), mz(z), divide)
    for (const s of [-.26, .26])
      fabric.box(skins.timber, mx(x) + (along === 'x' ? 0 : s), y + .012, mz(z) + (along === 'x' ? s : 0), along === 'x' ? .62 : .07, .03,
        along === 'x' ? .07 : .62, { tint: 0x94826a, cast: false })
    for (const k of [-.24, 0, .24])
      fabric.box(skins.timber, mx(x) + (along === 'x' ? k : 0), y + .034, mz(z) + (along === 'x' ? 0 : k), along === 'x' ? .2 : .86, .024,
        along === 'x' ? .86 : .2, { tint: pick(tones), cast: false }, between(-.03, .03))
  }
  for (let z = 449; z < 516; z += 3.05) lay(490.6, z, 'z')
  for (let x = 489.5; x < 545; x += 3.05) lay(x, 517.6, 'x')
}

// ---------------------------------------------------------------- landmarks

// Crossed hammers, cut from the pillar that was left standing before the
// chamber, with a lamp in a niche on each side.
function pillar(kit: Kit) {
  const { fabric, skins } = kit, f = new Frame(fabric, mx(438.5), mz(313.5), [0, -1]), y = ring + 2.2
  const place = f.place(0, y, 0, Math.PI / 2)
  fabric.lathe(skins.salt, place, [[1.13, 0], [1.13, .06], [1.1, .09], [1.0, .09], [.98, .07], [.98, 0]], 44)
  for (const s of [-1, 1]) {
    const lean = s * Math.PI / 4
    f.box(skins.salt, 0, y, .03 + s * .012, .1, 1.5, .07, {}, 0, lean)
    const head = p3(-Math.sin(lean) * .6, Math.cos(lean) * .6, 0)
    f.box(skins.salt, head.x, y + head.y, .045 + s * .012, .52, .2, .1, {}, 0, lean)
    f.box(skins.salt, head.x - Math.cos(lean) * s * .27, y + head.y - Math.sin(lean) * s * .27, .04 + s * .012, .12, .13, .08, {}, 0,
      lean + s * .4)
  }
  for (const u of [-1.95, 1.95]) {
    f.box(skins.salt, u - .29, y - .35, .05, .1, .86, .12)
    f.box(skins.salt, u + .29, y - .35, .05, .1, .86, .12)
    f.box(skins.salt, u, y + .1, .06, .72, .12, .14)
    f.box(skins.salt, u, y - .8, .1, .78, .1, .24)
    const lamp = f.at(u, y - .6, .11)
    fabric.lathe(skins.steel, turned(lamp.clone().setY(lamp.y - .15), 0), [[.07, 0], [.075, .03], [.05, .05]], 12, { tint: 0xd2ab62 })
    kit.glow(lamp, .05, 0xffbe76, 1.5)
    for (let k = 0; k < 4; k++) fabric.rod(skins.steel, lamp.clone().add(p3(Math.cos(k * 1.57) * .065, -.11, Math.sin(k * 1.57) * .065)),
      lamp.clone().add(p3(Math.cos(k * 1.57) * .055, .12, Math.sin(k * 1.57) * .055)), .005, { tint: 0xd2ab62, cast: false }, 4)
    fabric.lathe(skins.steel, turned(lamp.clone().setY(lamp.y + .11), 0), [[.075, 0], [.05, .05], [0, .07]], 12, { tint: 0xd2ab62 })
    kit.shine(f.at(u, y - .56, .24), 2.6, .07, [1, .8, .6], f.out)
    kit.shine(f.at(u, y - .5, .26), .35, .06, [1, .8, .6])
  }
}

// What passes along the walls: pipes, valves and cables.
function services(kit: Kit) {
  const { fabric, skins } = kit
  // From the second cone across to the east wall, and up again.
  const low = crust - 3.62
  pipe(kit, [at(452, crust - 3.45, 384), at(452, low, 384.6), at(456.6, low, 384.6), at(456.6, -1.35, 384.6), at(471.5, -1.35, 384.6),
    at(471.5, crust, 384.6)], .1, 0xcfccc2)
  flange(kit, at(456.6, -2.6, 384.6), up, .1)
  fabric.rod(skins.iron, at(464, -1.25, 384.6), at(464, crust, 384.6), .012, { tint: iron }, 5)
  // Along the long tunnel to the tanks.
  const y = tunnel + 2.38
  pipe(kit, [at(498.3, y, 429), at(498.3, y, 503.6), at(505, y, 503.6), at(505, y, 501), at(546.8, y, 501)], .07, 0xb9b6ac)
  for (const z of [443, 466, 490]) {
    flange(kit, at(498.3, y, z), p3(0, 0, 1), .07)
    fabric.box(skins.rust, mx(498.6), y - .1, mz(z + 3), .22, .04, .05, { tint: 0x857b73 })
  }
  wheel(kit, at(497.7, y, 455), p3(-1, 0, 0), .12)
  // Over the tanks, with a branch down to each.
  for (const x of [515, 525.5, 536]) {
    pipe(kit, [at(x, y, 501), at(x, y, 504.2), at(x, tunnel + 2.45, 504.2)], .06, 0xb9b6ac)
    flange(kit, at(x, y, 502.4), p3(0, 0, 1), .06)
  }
  // Air for the drills runs through the chamber on brackets.
  pipe(kit, [at(404.6, -1.2, 353), at(404.6, -1.2, 456.4), at(472.4, -1.2, 456.4), at(472.4, -1.2, 390)], .06, 0xa8a094, 'rust', 9)
  for (const z of [366, 384, 402, 420, 438]) fabric.box(skins.rust, mx(404.4), -1.29, mz(z), .2, .05, .05, { tint: 0x857b73 })
  // A hand rail on the stairs to the double doors.
  for (const [x, n] of [[504, 1], [520, -1]] as const) {
    fabric.rod(skins.steel, at(x, ring + .95, 382).add(p3(n * .08, 0, 0)), at(x, -6.8 + .95, 402.5).add(p3(n * .08, 0, 0)), .022,
      { tint: 0xb48a49 }, 7)
    for (const t of [.1, .5, .9])
      fabric.rod(skins.steel, at(x, ring + .95 - 2.2 * t, 382 + 20.5 * t),
        at(x, ring + .93 - 2.2 * t, 382 + 20.5 * t).add(p3(n * .08, 0, 0)), .012, { tint: 0xb48a49, cast: false }, 5)
  }
}

// Ribs of angle iron stiffen the ducts, and a lid covers the shaft by day.
function ducts(kit: Kit) {
  const { fabric, skins } = kit, tint = 0x8d8a84
  const rib = (a: Vector3, b: Vector3, y0: number, y1: number) => {
    const long = a.distanceTo(b), alongX = Math.abs(a.x - b.x) > .01, m = a.clone().lerp(b, .5)
    for (const p of [a, b]) fabric.box(skins.rust, p.x, (y0 + y1) / 2, p.z, .045, y1 - y0, .045, { tint })
    for (const y of [y0 + .008, y1 - .02])
      fabric.box(skins.rust, m.x, y, m.z, alongX ? long : .045, y === y0 + .008 ? .016 : .045, alongX ? .045 : long, { tint, cast: false })
  }
  for (const x of [424, 430, 436]) rib(at(x, 0, 460), at(x, 0, 466), duct, -3.7)
  for (const x of [459, 466]) rib(at(x, 0, 454), at(x, 0, 460), groundAt(mx(x), mz(457), divide), -3.3)
  for (const x of [472, 478]) rib(at(x, 0, 454), at(x, 0, 460), groundAt(mx(x), mz(457), divide), -3.65)

  const [x0, x1, z1] = [mx(shaft.x0), mx(shaft.x1), mz(shaft.z1)]
  for (const x of [x0, x1])
    fabric.box(skins.rust, x, .012, (mz(shaft.z0) + z1) / 2, .09, .03, (shaft.z1 - shaft.z0) * scale + .09, { tint: 0x857b73 })
  fabric.box(skins.rust, (x0 + x1) / 2, .012, z1, x1 - x0, .03, .09, { tint: 0x857b73 })
  // The lid lies beside it on the floor.
  const f = new Frame(fabric, x1 + .95, (mz(shaft.z0) + z1) / 2, [0, 1])
  f.box(skins.steel, 0, .02, 0, 1.5, .03, 1.36, { tint: 0x8c8982 })
  for (const u of [-.5, .5]) f.box(skins.rust, u, .042, 0, .07, .02, 1.3, { tint: 0x6e645c, cast: false })
}

// A row of batteries and a bench in the lamp room, whose light is never out.
function lampRoom(kit: Kit) {
  const { fabric, skins } = kit, f = new Frame(fabric, mx(391), mz(446), [0, 1])
  f.box(skins.timber, 0, ring + .8, .3, 3.4, .06, .56, { tint: oak })
  for (const u of [-1.55, 0, 1.55]) f.box(skins.timber, u, ring + .39, .3, .08, .78, .48, { tint: beam })
  for (let i = 0; i < 6; i++) {
    f.box(skins.steel, -1.4 + i * .3, ring + .96, .3, .24, .26, .3, { tint: 0x4a4d4b })
    for (const s of [-.07, .07])
      fabric.rod(skins.steel, f.at(-1.4 + i * .3 + s, ring + 1.09, .3), f.at(-1.4 + i * .3 + s, ring + 1.13, .3), .014,
        { tint: 0xd2ab62, cast: false }, 6)
  }
  for (let i = 0; i < 5; i++)
    fabric.rod(skins.iron, f.at(-1.33 + i * .3, ring + 1.12, .3), f.at(-1.17 + i * .3, ring + 1.12, .3), .008, { tint: iron, cast: false },
      4)
}

export function mine(kit: Kit) {
  corners(kit)
  scree(kit)
  timbering(kit)
  duckboards(kit)
  pillar(kit)
  services(kit)
  ducts(kit)
  lampRoom(kit)
}
