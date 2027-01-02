import { Matrix4, Vector3 } from 'three'
import { Frame, type Paint } from '../fabric.ts'
import { moulding, type Spot2 } from '../outlines.ts'
import { pipe, railing, towards, turned, window, type Kit } from './details.ts'
import { chalk, dark, frame as green, sill, steel } from './finishes.ts'
import { generators, penstock, sluices, upperWorks } from './layout.ts'
import { bank, hall, mx, mz, scale, yard } from './plan.ts'

const flat = (at: Vector3) => new Matrix4().makeTranslation(at.x, at.y, at.z)

// Three gates in the wall of the outlet works, with the gallery of its winches above.
function gates(kit: Kit) {
  const { fabric, skins } = kit
  const { x, z, depth, spring, rise, spans, ledge } = sluices
  const length = (404 - 226) * scale
  const f = new Frame(fabric, x, z, [-1, 0])
  const pieces = 16
  const wall: Paint = { ground: [yard, yard], eaves: ledge }
  let from = 0
  // North of the first gate the ground still climbs to the yard.
  const footOf = (u: number) => u < 1.2 ? yard - .33 + .19 * u : yard
  for (const [u0, u1] of spans) {
    f.sheet(skins.board, from, footOf(from), u0, ledge, 0, wall)
    from = u1
    const half = (u1 - u0) / 2, middle = (u0 + u1) / 2
    const curve = (k: number, out = 0) => {
      const angle = Math.PI * k / pieces
      return { u: middle - (half + out) * Math.cos(angle), y: spring + (rise + out) * Math.sin(angle) }
    }
    const reveal: Paint = { tint: 0xe2e4dc, grain: 9 }
    fabric.quad(skins.cast, f.at(u0, yard, 0), f.at(u0, yard, -depth), f.at(u0, spring, 0), f.at(u0, spring, -depth), reveal)
    fabric.quad(skins.cast, f.at(u1, yard, -depth), f.at(u1, yard, 0), f.at(u1, spring, -depth), f.at(u1, spring, 0), reveal)
    for (let k = 0; k < pieces; k++) {
      const [p, q] = [curve(k), curve(k + 1)]
      fabric.quad(skins.board, f.at(p.u, p.y, 0), f.at(q.u, q.y, 0), f.at(p.u, ledge, 0), f.at(q.u, ledge, 0), wall)
      fabric.quad(skins.cast, f.at(p.u, p.y, -depth), f.at(q.u, q.y, -depth), f.at(p.u, p.y, 0), f.at(q.u, q.y, 0), reveal)
      // The gate behind it, in strips up to the curve.
      const g = -depth + .02
      fabric.quad(skins.gate, f.at(p.u, yard, g), f.at(q.u, yard, g), f.at(p.u, p.y, g), f.at(q.u, q.y, g),
        { ground: [yard, yard], tint: 0xe9efe9 })
    }
    const stones = 17
    for (let k = 0; k < stones; k++) {
      const angle = Math.PI * (k + .5) / stones, r = [half + .2, rise + .2] as const
      const [du, dy] = [-r[0] * Math.cos(angle), r[1] * Math.sin(angle)]
      f.box(skins.cast, middle + du, spring + dy, .05, .4, Math.PI * (half + rise + .5) / 2 / stones, .16,
        { tint: k % 2 ? 0xecede6 : sill }, 0, -Math.atan2(dy / r[1] * r[0], -du / r[0] * r[1]))
    }
    for (const u of [u0 - .2, u1 + .2])
      f.block(skins.cast, u, (footOf(u) + spring) / 2, .065, .4, spring - footOf(u), .13, { tint: sill, grain: 9 }, 'kb')
    // Girders, posts and the wheels in the slots.
    for (const y of [.28, 1.02, 1.85, 2.75, 3.72, 4.7]) {
      const wide = y < 2.9 ? half : half * Math.sqrt(Math.max(.05, 1 - ((y - 2.9) / rise) ** 2))
      f.box(skins.machine, middle, yard + y, -depth + .12, 2 * wide - .06, .07, .2, { tint: 0xc9d6cd })
      f.box(skins.machine, middle, yard + y, -depth + .23, 2 * wide - .06, .24, .035, { tint: 0xdde7df })
    }
    for (let k = 0; k < 7; k++) {
      const u = u0 + .35 + (2 * half - .7) * k / 6
      const y = 2.9 + rise * Math.sqrt(Math.max(0, 1 - ((u - middle) / half) ** 2))
      f.box(skins.machine, u, yard + y / 2, -depth + .07, .06, y, .1, { tint: 0xc9d6cd })
    }
    for (const u of [u0 + .1, u1 - .1]) for (const y of [.65, 1.7, 2.75])
      fabric.lathe(skins.rust, f.place(u, yard + y, -depth + .2, 0, Math.PI / 2), [[0, -.06], [.15, -.06], [.15, -.06], [.15, .06],
        [.15, .06], [0, .06]], 14, { tint: 0xcfcabf })
    // The sill reaches back to the gate: nothing else closes the foot of the niche.
    f.box(skins.rough, middle, yard - .03, .17 - (depth + .17) / 2, 2 * half, .24, depth + .17, { tint: 0xb6bab0 })
  }
  f.sheet(skins.board, from, yard, length, ledge, 0, wall)
  for (const u of [.6, 7.45, 14.55, 21.5])
    f.block(skins.cast, u, (footOf(u) + ledge) / 2, .05, .5, ledge - footOf(u), .2, { tint: 0xeeefe8, grain: 9, ground: [yard, yard],
      eaves: ledge }, 'kb')

  // A walkway on the ledge, and the winches' gallery with its row of windows.
  moulding(fabric, skins.cast, [{ a: [x, z], b: [x, z + length], normal: [-1, 0] }], false, [[-.02, ledge - .02], [.6, ledge - .02],
    [.6, ledge + .22], [-1.2, ledge + .22]], { tint: sill })
  railing(kit, [f.at(.1, ledge + .22, .5), f.at(length - .1, ledge + .22, .5)], 1.05, 1.7)
  const g = f.shifted(-.62), base = ledge + .22
  g.sheet(skins.lime, 0, base, length, upperWorks.top, 0, { ground: [base, base], eaves: upperWorks.top, tint: 0xf6f3e8, grain: 7 })
  for (let k = 0; k < 9; k++) window(kit, g, 1.55 + 2.4 * k, base + .75, 1.7, 1.45, { cols: 3, rows: 2 })
  const { x0, z0, x1, z1, top } = upperWorks
  for (const [a, b, normal] of [
    [[x0, z + length], [x0, z1], [-1, 0]], [[x1, z1], [x1, z0], [1, 0]], [[x1, z0], [x0, z0], [0, -1]], [[x0, z1], [x1, z1], [0, 1]],
  ] as const)
    new Frame(fabric, ...a, normal).sheet(skins.lime, 0, 9.6, Math.hypot(b[0] - a[0], b[1] - a[1]), top, 0,
      { ground: [9.6, 9.6], eaves: top, tint: 0xf6f3e8, grain: 3 })
  // It stands out over the wall that looks at the dam.
  const p = (x: number, z: number) => new Vector3(x, 9.6, z)
  fabric.quad(skins.cast, p(x1 - 1.3, z0), p(x1, z0), p(x1 - 1.3, z1), p(x1, z1), { tint: sill, grain: 3, cast: false })
  const roof = [[[x0, z1], [x1, z1], [0, 1]], [[x1, z1], [x1, z0], [1, 0]], [[x1, z0], [x0, z0], [0, -1]],
    [[x0, z0], [x0, z1], [-1, 0]]] as const
  moulding(fabric, skins.cast, roof.map(([a, b, normal]) => ({ a, b, normal })), true, [[-.02, top - .02], [.8, top - .02], [.8, top + .2],
    [-6, top + .2]], { tint: sill, grain: 3 })
}

// A generator on its square base: stator, cover, exciter and a panel with dials.
function generator(kit: Kit, x: number, z: number, wide: number) {
  const { fabric, skins } = kit
  const r = generators.radius, place = flat(new Vector3(x, hall, z))
  fabric.block(skins.cast, new Matrix4().makeTranslation(x, hall + .21, z), [wide, .42, 1.75], { tint: 0xe6e8e0, grain: 11 }, 'b')
  fabric.lathe(skins.machine, place, [[r, .42], [r + .015, .44], [r + .015, .58], [r + .015, .58], [r - .03, .6], [r - .03, .6],
    [r - .03, 2.02], [r - .03, 2.02],
    [r + .015, 2.04], [r + .015, 2.18], [r + .015, 2.18], [r - .03, 2.21], [.57, 2.35], [.44, 2.42], [.44, 2.42], [.46, 2.46], [.46, 2.98],
    [.46, 2.98], [.42, 3.03],
    [.3, 3.07], [.3, 3.07], [.3, 3.44], [.26, 3.5], [.1, 3.53], [.1, 3.53], [.1, 3.62], [0, 3.64]], 36, { tint: 0xf0f6f1 })
  for (let i = 0; i < 24; i++) {
    const angle = 2 * Math.PI * i / 24, at = (out: number, y: number) => [x + out * Math.cos(angle), hall + y,
      z - out * Math.sin(angle)] as const
    if (i % 4 === 0) { fabric.box(skins.machine, ...at(r - .015, 1.31), .05, 1.4, .08, { tint: 0xd5e2d9 }, angle); continue }
    for (const y of [.88, 1.0, 1.12, 1.55, 1.67, 1.79])
      fabric.box(skins.iron, ...at(r - .032, y), .02, .035, .12, { tint: 0x20262a, cast: false }, angle)
  }
  for (let i = 0; i < 12; i++) {
    const angle = 2 * Math.PI * (i + .3) / 12
    fabric.lathe(skins.iron, flat(new Vector3(x + (r - .01) * Math.cos(angle), hall + 2.18, z + (r - .01) * Math.sin(angle))),
      [[.026, 0], [.026, .035], [0, .035]], 6, { tint: steel, cast: false })
  }
  // The panel looks east, towards the stairs.
  const f = new Frame(fabric, x + r - .09, z, [1, 0])
  f.box(skins.machine, 0, hall + 1.32, .06, .56, .82, .12, { tint: 0xdce8e0 })
  for (const u of [-.16, 0, .16]) {
    fabric.lathe(skins.glaze, f.place(u, hall + 1.54, .12, Math.PI / 2), [[.06, 0], [.06, .016], [0, .016]], 16,
      { tint: 0xe9e8dc, cast: false })
    f.box(skins.iron, u + .008, hall + 1.55, .138, .006, .05, .003, { tint: dark, cast: false }, 0, .6)
    fabric.lathe(skins.glaze, f.place(u, hall + 1.27, .12, Math.PI / 2), [[.018, 0], [.018, .02], [0, .024]], 8,
      { tint: u ? 0x7c2e22 : 0xd8b26a, cast: false })
  }
}

// The travelling crane under the shell.
function hallCrane(kit: Kit) {
  const { fabric, skins } = kit
  const [z0, z1] = [mz(611.4), mz(701.6)], y = hall + 4.95
  for (const [z, nz] of [[z0, 1], [z1, -1]] as const) {
    fabric.box(skins.machine, mx(706), y - .1, z + nz * .3, mx(790) - mx(622), .2, .16, { tint: green, step: 2 })
    fabric.box(skins.rust, mx(706), y + .04, z + nz * .3, mx(790) - mx(622), .07, .06, { tint: 0xd8d2c6, step: 2 })
    for (let x = 628; x < 790; x += 21) fabric.box(skins.plaster, mx(x), y - .4, z + nz * .22, .3, .42, .44, { tint: chalk })
  }
  const x = mx(668)
  for (const dx of [-.55, .55]) {
    fabric.block(skins.machine, new Matrix4().makeTranslation(x + dx, y + .42, (z0 + z1) / 2), [.06, .5, z1 - z0 - .3],
      { tint: 0xf0f6f1, grain: 8 })
    for (const dy of [.17, .68]) fabric.box(skins.machine, x + dx, y + dy, (z0 + z1) / 2, .24, .045, z1 - z0 - .3, { tint: 0xf0f6f1 })
  }
  fabric.box(skins.machine, x, y + .86, mz(658), 1.3, .3, .9, { tint: 0xdce8e0 })
  for (const dz of [-.06, .06])
    fabric.rod(skins.iron, new Vector3(x, y + .7, mz(658) + dz), new Vector3(x, y - .75, mz(658) + dz), .011, { tint: dark }, 5)
  fabric.box(skins.machine, x, y - .9, mz(658), .16, .34, .3, { tint: 0xd9b36a })
}

// The pipe rests on saddles along the ledge.
function pipeline(kit: Kit) {
  const { fabric, skins } = kit
  const { line, y, radius } = penstock
  const points = line.map(([x, z]) => new Vector3(x, y, z))
  // Round the bend in short lengths.
  const smooth: Vector3[] = [points[0]!]
  const [p, q] = [points[1]!, points[3]!], corner = new Vector3(q.x, y, p.z)
  for (let t = 0; t <= 1.001; t += .125)
    smooth.push(p.clone().multiplyScalar((1 - t) ** 2).addScaledVector(corner, 2 * t * (1 - t)).addScaledVector(q, t * t))
  smooth.push(points[4]!)
  pipe(kit, smooth, radius, 0xf0f6f1, 'machine', 28)
  for (const [a, b] of [[points[0]!, p], [q, points[4]!]] as const) {
    const count = Math.round(a.distanceTo(b) / 2.4), way = b.clone().sub(a).normalize()
    for (let k = 0; k <= count; k++) {
      const at = a.clone().lerp(b, Math.min(.985, Math.max(.01, k / count))).addScaledVector(way, -.05)
      fabric.lathe(skins.machine, towards(at, at.clone().add(way)), [[radius, 0], [radius + .1, 0], [radius + .1, 0], [radius + .1, .1],
        [radius + .1, .1], [radius, .1]], 28, { tint: 0xdce8e0 })
    }
  }
  for (const [x, z, w, d] of penstock.piers) {
    fabric.block(skins.board, new Matrix4().makeTranslation(mx(x), (bank + y - radius * .55) / 2, mz(z)), [w, y - radius * .55 - bank, d],
      { ground: [bank, bank], eaves: y, grain: 7 }, 'b')
  }
}

// Strings of porcelain discs, a lattice beam over the switchyard and the lines
// from the powerhouse to a mast on the hill.
function discs(kit: Kit, from: Vector3, to: Vector3, count = 9, r = .14) {
  const length = from.distanceTo(to)
  const profile: Spot2[] = [[.02, 0]]
  for (let i = 0; i < count; i++) {
    const y = length * (i + .5) / count
    profile.push([.035, y - .045], [r, y - .012], [r, y - .012], [r * .96, y + .008], [.05, y + .042])
  }
  profile.push([.02, length])
  kit.fabric.lathe(kit.skins.glaze, towards(from, to), profile, 11, { tint: 0x7a4632 })
}

function wire(kit: Kit, a: Vector3, b: Vector3, sag: number, r = .013) {
  const steps = 14
  const at = (t: number) => a.clone().lerp(b, t).setY(a.y + (b.y - a.y) * t - 4 * sag * t * (1 - t))
  for (let i = 0; i < steps; i++) kit.fabric.rod(kit.skins.iron, at(i / steps), at((i + 1) / steps), r, { tint: 0x33383a }, 4)
}

function truss(kit: Kit, a: Vector3, b: Vector3, wide: number, bays: number, r = .03) {
  const { fabric, skins } = kit
  const way = b.clone().sub(a).normalize()
  const side = Math.abs(way.y) > .8 ? new Vector3(1, 0, 0) : new Vector3().crossVectors(way, new Vector3(0, 1, 0)).normalize()
  const rise = new Vector3().crossVectors(side, way)
  const chord = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => side.clone().multiplyScalar(i! * wide / 2).addScaledVector(rise,
    j! * wide / 2))
  const paint: Paint = { tint: 0xaeb9b3, step: 3 }
  for (const c of chord) fabric.rod(skins.machine, a.clone().add(c), b.clone().add(c), r * 1.5, paint, 5)
  for (let k = 0; k < bays; k++) {
    const [p, q] = [a.clone().lerp(b, k / bays), a.clone().lerp(b, (k + 1) / bays)]
    for (let i = 0; i < 4; i++) {
      const [c, e] = [chord[i]!, chord[(i + 1) % 4]!]
      fabric.rod(skins.machine, p.clone().add(k % 2 ? c : e), q.clone().add(k % 2 ? e : c), r, paint, 4)
    }
  }
}

function lines(kit: Kit) {
  const { fabric, skins } = kit
  const x = mx(490), y = 12.1
  const [north, south] = [new Vector3(x, 0, mz(494)), new Vector3(x, 0, mz(711))]
  for (const [p, base] of [[north, 8.7], [south, 5.4]] as const) for (const side of [-1, 1])
    fabric.rod(skins.cast, new Vector3(p.x + side * .95, base, p.z), new Vector3(p.x + side * .3, y + .1, p.z), .2, { tint: 0xf0f1ea }, 14,
      .7)
  truss(kit, new Vector3(x, y + .3, north.z - .5), new Vector3(x, y + .3, south.z + .5), .7, 24)
  const mast = new Vector3(-10, 30, 150)
  for (const [i, z] of [545, 603, 661].entries()) {
    const at = new Vector3(x, y, mz(z)), out = new Vector3(mx(619), 11.7 + (i === 1 ? .7 : 0), mz(626 + 26 * i))
    const [e, w] = [at.clone().add(new Vector3(.4, .1, 0)), at.clone().add(new Vector3(-.4, .1, 0))]
    const [e1, w1] = [e.clone().add(new Vector3(1.3, -.25, 0)), w.clone().add(new Vector3(-1.3, -.2, .2))]
    discs(kit, e, e1)
    discs(kit, w, w1)
    const o1 = out.clone().add(new Vector3(-1.25, -.1, 0))
    discs(kit, out, o1)
    wire(kit, e1, o1, .7)
    wire(kit, w1, mast.clone().add(new Vector3(0, 0, 4 * i - 4)), 5.5, .016)
    wire(kit, e1, w1, .85)
    discs(kit, at.clone().setY(y - .02), at.clone().setY(y - 1.2), 8, .12)
  }
}

// A transformer: tank, cooling fins, conservator and three bushings.
export function transformer(kit: Kit, at: Vector3, yaw: number, height: number) {
  const { fabric, skins } = kit
  const place = (x: number, y: number, z: number) => turned(new Vector3(x, y, z).applyAxisAngle(new Vector3(0, 1, 0), yaw).add(at), yaw)
  const tank: Paint = { tint: 0xf0f6f1 }
  fabric.block(skins.rough, place(0, .13, 0), [2.5, .26, 2], { grain: 9 }, 'b')
  fabric.block(skins.machine, place(0, 1.08, 0), [2.1, 1.6, 1.16], tint(tank), 'b')
  fabric.bar(skins.machine, place(0, 1.93, 0), [2.26, .1, 1.32], { tint: 0xdce8e0 })
  for (const side of [-1, 1]) {
    // Radiators: flat elements side by side, closed towards the yard.
    fabric.block(skins.machine, place(0, 1.09, side * .75), [1.98, 1.24, .38], tint(tank))
    for (let i = 0; i < 12; i++) fabric.bar(skins.machine, place(-.935 + .17 * i, 1.09, side * .945), [.1, 1.16, .045], { tint: 0xdce8e0 })
  }
  const drum = place(-.92, height + .2, 0).multiply(new Matrix4().makeRotationX(Math.PI / 2)).multiply(new Matrix4().makeTranslation(0, -.8,
    0))
  fabric.lathe(skins.machine, drum, [[0, 0], [.22, .02], [.26, .08], [.26, 1.52], [.22, 1.58], [0, 1.6]], 20, tank)
  for (const z of [-.5, .5]) fabric.bar(skins.machine, place(-.92, 2.05, z), [.08, .2, .08], tank)
  for (const [i, u] of [-.25, .35, .92].entries()) {
    const [p, q] = [1.98, 2.95].map(y => new Vector3(u, y, i % 2 ? -.2 : -.05).applyAxisAngle(new Vector3(0, 1, 0),
      yaw).add(at)) as [Vector3, Vector3]
    discs(kit, p, q, 7, .12)
    fabric.rod(skins.iron, q, q.clone().setY(q.y + .2), .025, { tint: steel }, 8)
  }
}
const tint = (paint: Paint): Paint => ({ ...paint, grain: 9 })

// The board that shows how high the water stands in the spillway.
function gauge(kit: Kit) {
  const { skins } = kit
  const f = new Frame(kit.fabric, mx(474), mz(376), [0, -1])
  f.sheet(skins.paint, -.27, .15, .27, 5.2, .012, { tint: 0xe9e7dc, cast: false })
  for (let k = 0; k < 50; k++) {
    const w = k % 10 === 0 ? .27 : k % 5 === 0 ? .2 : .13
    f.sheet(skins.paint, -.27, .2 + k * .1, -.27 + w, .25 + k * .1, .016, { tint: k % 10 === 0 ? 0x8a3b2c : 0x2c302f, cast: false })
  }
  // Drains along the foot of the wall.
  for (const x of [500, 484, 460, 402, 384, 362]) {
    const d = new Frame(kit.fabric, mx(x), mz(376), [0, -1])
    kit.fabric.lathe(skins.rust, d.place(0, 1.1, 0, Math.PI / 2), [[.05, 0], [.05, .09], [.05, .09], [.038, .09], [.038, .09], [.038, .01],
      [0, .01]], 12, { tint: 0x9b968c })
  }
}

export function works(kit: Kit) {
  gates(kit)
  for (const [x0, x1] of generators.bases) generator(kit, mx((x0 + x1) / 2), mz(generators.z), (x1 - x0) * scale)
  hallCrane(kit)
  pipeline(kit)
  lines(kit)
  gauge(kit)
}
