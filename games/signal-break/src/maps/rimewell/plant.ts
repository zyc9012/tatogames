import { Matrix4, Vector3 } from 'three'
import { choices } from '../choices.ts'
import { Frame } from '../fabric.ts'
import { bolts, flange, girder, pipe, railing, timber, towards, turned, wheel, type Kit } from './details.ts'
import { beam, dark, iron } from './finishes.ts'
import { mound } from './goods.ts'
import { chute, cones, conveyor, fan, silo, vats, vessels } from './layout.ts'
import { crust, landing, mx, mz, pit, ring, scale, yard } from './plan.ts'

const p3 = (x: number, y: number, z: number) => new Vector3(x, y, z)
const at = (x: number, y: number, z: number) => p3(mx(x), y, mz(z))
const up = p3(0, 1, 0)
const metal = 0xcfccc2

// A flat round lid, wide enough to need light of its own.
function disc({ fabric, skins }: Kit, finish: 'yard' | 'cast' | 'steel', x: number, y: number, z: number, r: number, tint: number,
  sides = 24) {
  const on = (k: number) => p3(x + r * Math.cos(2 * Math.PI * k / sides), y, z - r * Math.sin(2 * Math.PI * k / sides))
  for (let i = 0; i < sides; i++) fabric.quad(skins[finish], on(i), on(i + 1), p3(x, y, z), p3(x, y, z), { tint, grain: 5 })
}

// The silo by the hall: corrugated iron held by hoops. A gallery brings the
// salt down from the hall into its lid.
function store(kit: Kit) {
  const { fabric, skins } = kit
  const [x, z, r, top] = [mx(silo.x), mz(silo.z), silo.radius * .985, silo.top]
  const sides = 40
  for (let i = 0; i < sides; i++) {
    const [a, b] = [2 * Math.PI * i / sides, 2 * Math.PI * (i + 1) / sides]
    const on = (angle: number, y: number, out = 0) => p3(x + (r + out) * Math.cos(angle), y, z - (r + out) * Math.sin(angle))
    const paint = { ground: [yard, yard] as const, eaves: top, shift: i * 2 * Math.PI * r / sides, lift: 0 }
    fabric.quad(skins.cast, on(a, yard, .07), on(b, yard, .07), on(a, .62, .07), on(b, .62, .07), { ...paint, tint: 0xc4c1b8 })
    fabric.quad(skins.tin, on(a, .55), on(b, .55), on(a, top), on(b, top), { ...paint, tint: 0xc9c1b4 })
  }
  const place = turned(p3(x, 0, z), 0)
  for (const y of [1.55, 2.75, 3.95, 5.15, 6.3])
    fabric.lathe(skins.rust, place, [[r, y], [r + .05, y], [r + .05, y], [r + .05, y + .12], [r + .05, y + .12], [r, y + .12]], 40,
      { tint: 0x8b8178 })
  fabric.lathe(skins.cast, place, [[r + .07, .62], [r, .62]], 40, { tint: 0xc4c1b8 })
  disc(kit, 'yard', x, top + .005, z, r + .02, 0x9a9b9f, 32)
  fabric.lathe(skins.steel, place, [[r - .02, top - .1], [r + .07, top - .1], [r + .07, top - .1], [r + .07, top + .05],
    [r + .07, top + .05], [r - .04, top + .05], [r - .04, top + .05], [r - .04, top]], 40, { tint: 0x7d817f })
  mound(kit, p3(x + .1, top + .01, z), 1.7, 1.5, .3)

  // Its gallery hangs between the hall and the filling pipe.
  const { from: { x: fx, y: fy, z: fz }, to: { x: tx, y: ty, z: tz }, wide, high, over } = conveyor
  const [from, to] = [p3(fx, fy, fz), p3(tx, ty, tz)]
  const way = to.clone().sub(from), length = way.length()
  way.normalize()
  const side = new Vector3().crossVectors(up, way).normalize(), rise = new Vector3().crossVectors(way, side)
  const frame = (u: number, v: number, t: number) =>
    from.clone().addScaledVector(side, u).addScaledVector(rise, v).addScaledVector(way, t)
  const board = (a: Vector3, b: Vector3, c: Vector3, d: Vector3, tint: number, finish: 'grey' | 'tin' = 'grey') =>
    fabric.quad(skins[finish], a, b, c, d, { tint, grain: 6, eaves: 12, ground: [2, 2] })
  const far = length + over, w = wide / 2
  board(frame(-w, 0, 0), frame(-w, 0, far), frame(-w, high, 0), frame(-w, high, far), 0xf0ebe2)
  board(frame(w, 0, far), frame(w, 0, 0), frame(w, high, far), frame(w, high, 0), 0xf0ebe2)
  board(frame(-w, 0, far), frame(w, 0, far), frame(-w, high, far), frame(w, high, far), 0xf0ebe2)
  // One corner of its near end stands out of the wall.
  board(frame(w, 0, 0), frame(-w, 0, 0), frame(w, high, 0), frame(-w, high, 0), 0xf0ebe2)
  board(frame(-w, 0, 0), frame(w, 0, 0), frame(-w, 0, far), frame(w, 0, far), 0xb7ada0)
  // Sheets of iron above, boards below.
  const roof = (s: number, t: number, lift: number) => frame(s * (w + .2), high + lift, t), end = far + .15
  board(roof(-1, end, .02), roof(1, end, .02), roof(-1, 0, .02), roof(1, 0, .02), 0x9a938a, 'tin')
  board(roof(1, end, 0), roof(-1, end, 0), roof(1, 0, 0), roof(-1, 0, 0), 0xb7ada0)
  for (const s of [-1, 1]) {
    timber(kit, frame(s * (w + .03), .06, 0), frame(s * (w + .03), .06, far), .08, .22)
    timber(kit, frame(s * (w + .03), high - .06, 0), frame(s * (w + .03), high - .06, far), .08, .2)
    for (let t = 0; t <= far + .01; t += far / 4) timber(kit, frame(s * (w + .03), .06, t), frame(s * (w + .03), high - .1, t), .1, .1)
    for (let i = 0; i < 4; i++) {
      const place = new Matrix4().makeBasis(way.clone().multiplyScalar(-s), rise, side.clone().multiplyScalar(s))
        .setPosition(frame(s * (w + .012), 1.12, far * (i + .5) / 4))
      fabric.sheet(skins.glow, 2, 2, (column, row, p, n) => {
        p.set((column - .5) * 1.05, (row - .5) * .62, .02).applyMatrix4(place)
        n.set(0, 0, 1).transformDirection(place)
        return [column, row]
      }, { tint: 0x9b7c58, cast: false })
      const bar = (x: number, y: number, long: number, high: number, tint: number) =>
        fabric.bar(skins.timber, place.clone().multiply(new Matrix4().makeTranslation(x, y, .03)), [long, high, .05], { tint, cast: false })
      for (const k of [-1, 1]) {
        bar(0, k * .34, 1.19, .07, beam)
        bar(k * .56, 0, .07, .62, beam)
        bar(k * .175, 0, .025, .61, dark)
      }
      bar(0, 0, 1.05, .025, dark)
    }
  }
  fabric.lathe(skins.steel, turned(p3(x, chute.bottom, z), 0), [[.42, 0], [.42, .06], [.42, .06], [.3, .1],
    [.3, chute.top - chute.bottom - .3], [.42, chute.top - chute.bottom], [.42, chute.top - chute.bottom + .1]], 20, { tint: 0xa9aba6 })
}

// The two evaporators rise from the pit through the floor of the hall into its
// roof. Their cones let the salt fall below.
function evaporators(kit: Kit) {
  const { fabric, skins } = kit, r = vessels.radius
  for (const [i, [px, pz]] of vessels.places.entries()) {
    const [x, z] = [mx(px), mz(pz)], place = turned(p3(x, 0, z), 0), paint = { tint: metal }
    fabric.lathe(skins.steel, place, [[r + .12, 0], [r + .12, .16], [r + .02, .2], [r, .22], [r, 1.6], [r, 3], [r, 4.4], [r, 5],
      [r - .03, 5.26], [r - .22, 5.6], [r - .62, 5.88], [.52, 6.04], [.5, 6.6], [.44, 6.7], [.44, 7.4]], 56, paint)
    for (const y of [.56, 1.8, 3.04, 4.28, 4.92]) {
      fabric.lathe(skins.steel, place, [[r - .002, y], [r + .02, y], [r + .02, y], [r + .02, y + .13], [r + .02, y + .13],
        [r - .002, y + .13]], 56, { tint: 0xb9b6ac })
      for (let k = 0; k < 44; k++) {
        const a = 2 * Math.PI * k / 44, way = p3(Math.cos(a), 0, Math.sin(a))
        bolts(kit, [p3(x, y + .065, z).addScaledVector(way, r + .018)], way, .018, 0xa8a59b)
      }
    }
    flange(kit, p3(x, 6.14, z), up, .5, 0x8d877e)

    // Towards the door of the hall: a manhole, a gauge and two glasses.
    const on = (a: number, out = 0) => new Frame(fabric, x, z, [Math.sin(a), Math.cos(a)]).shifted(r + out)
    const turn = i ? -.15 : 0
    const m = on(-.38 + turn)
    fabric.lathe(skins.rust, m.place(0, 1.12, -.03, Math.PI / 2), [[.4, 0], [.42, .06], [.36, .07], [.36, .12], [.33, .16], [0, .17]], 26,
      { tint: 0x857b73 })
    wheel(kit, m.at(0, 1.12, .24), m.out, .17)
    const g = on(.02 + turn)
    fabric.lathe(skins.steel, g.place(0, 2.2, 0, Math.PI / 2), [[.16, 0], [.16, .06], [.13, .065]], 24, { tint: 0xc9a765 })
    fabric.lathe(skins.glaze, g.place(0, 2.2, 0, Math.PI / 2), [[.135, .05], [0, .05]], 24, { tint: 0xeeeade, cast: false })
    g.box(skins.iron, .03, 2.225, .054, .012, .13, .004, { tint: dark, cast: false }, 0, -.7)
    for (const [y0, y1] of [[1.45, 2.65], [3.3, 4.15]] as const) {
      const q = on(.36 + turn, .1)
      fabric.rod(skins.glow, q.at(0, y0, 0), q.at(0, y1, 0), .026, { tint: 0xa9835a, cast: false }, 8)
      for (const y of [y0 - .02, y1 + .02]) fabric.rod(skins.steel, q.at(0, y, -.12), q.at(0, y, .02), .026, { tint: 0xc9a765 }, 7)
      for (const u of [-.055, .055])
        fabric.rod(skins.steel, q.at(u, y0 - .03, 0), q.at(u, y1 + .03, 0), .007, { tint: 0xc9a765, cast: false }, 5)
    }

    // Steam goes up behind the trusses and out through the roof.
    pipe(kit, [p3(x, 7.35, z), p3(x, 8.7, z), p3(x, 9.3, z - .7), p3(x, 9.7, mz(352) + .4), p3(x, 10.2, mz(352)), p3(x, 11, mz(352))], .4,
      0xc3c0b6, 'steel', 20)
    const stack = turned(p3(x, 0, mz(352)), 0)
    fabric.lathe(skins.tin, stack, [[.44, 9.6], [.44, 14.4], [.44, 14.4], [.53, 14.4], [.53, 14.4], [.53, 14.6], [.53, 14.6], [.4, 14.6],
      [.4, 14.2]], 24, { tint: 0x9b9fa1 })
    for (const [dx, dz] of [[3, 1.5], [-3, 1.5], [0, -3.6]] as const)
      fabric.rod(skins.iron, p3(x, 14, mz(352)), p3(x + dx, 9.9, mz(352) + dz), .012, { tint: iron, cast: false }, 5)

    // The cone under the floor, and the valve that ends it.
    const top = cones.top
    fabric.lathe(skins.steel, place, [[r + .02, top + .1], [r + .02, top - .62], [r + .02, top - .62], [r + .07, top - .62],
      [r + .07, top - .62], [r + .07, top - .74], [r + .07, top - .74], [r, top - .76], [r * .72, top - 1.42], [r * .46, top - 2.08],
      [.36, top - 2.72], [.36, top - 2.92]].reverse() as [number, number][], 48, { tint: 0xc4c1b7 })
    flange(kit, p3(x, top - 2.96, z), up, .36, 0x8d877e)
    fabric.lathe(skins.rust, place, [[0, top - 3.5], [.2, top - 3.5], [.22, top - 3.42], [.22, top - 3.02], [.3, top - 3]], 18,
      { tint: 0x9d9289 })
    for (let k = 0; k < 8; k++) {
      const a = 2 * Math.PI * k / 8 + .2, way = p3(Math.cos(a), 0, Math.sin(a))
      fabric.rod(skins.steel, p3(x, top - .78, z).addScaledVector(way, r + .012), p3(x, top - 2.7, z).addScaledVector(way, .372), .016,
        { tint: 0xb3b0a6 }, 5)
    }
    for (let k = 0; k < 26; k++) {
      const a = 2 * Math.PI * k / 26, way = p3(Math.cos(a), 0, Math.sin(a))
      bolts(kit, [p3(x, top - .74, z).addScaledVector(way, r + .045)], p3(0, -1, 0), .026, 0x8d877e)
    }
    const v = new Frame(fabric, x, z, [i ? .5 : -.5, .866])
    fabric.rod(skins.steel, v.at(0, top - 3.22, .18), v.at(0, top - 3.22, .52), .035, { tint: 0x8a857e }, 7)
    wheel(kit, v.at(0, top - 3.22, .54), v.out, .2)
    // Salt has gathered on the floor below.
    mound(kit, p3(x + (i ? .3 : -.2), pit, z), .85, .75, .3, 0, 0xffffff, 8, false)
  }
  const [a, b] = vessels.places, y = 4
  pipe(kit, [at(a[0], y, a[1] + 2).add(p3(r - .4, 0, 0)), at(b[0], y, b[1] + 2).add(p3(-r + .4, 0, 0))], .15, metal)
  pipe(kit, [at(b[0], .95, b[1]).add(p3(r - .05, 0, 0)), at(b[0], .95, b[1]).add(p3(r + .55, 0, 0)),
    at(b[0], 6.6, b[1]).add(p3(r + .55, 0, 0)), p3(mx(476) - .28, 6.6, mz(b[1])), p3(mx(476) - .28, 6.6, mz(424))], .1, metal)
  // Chequered plates cover the pit around them.
  for (const [x0, z0, x1, z1] of [[429, 374.5, 461, 377], [429, 391, 461, 393.5]] as const)
    fabric.box(skins.steel, mx((x0 + x1) / 2), .012, mz((z0 + z1) / 2), (x1 - x0) * scale, .024, (z1 - z0) * scale,
      { tint: 0x8c8982, cast: false })

  // Brine runs from the first cone to the tun, and up the east wall from the other.
  const low = crust - 3.62, [ax, az] = [mx(a[0]), mz(a[1])], tun = mz(435.5)
  pipe(kit, [p3(ax, crust - 3.45, az), p3(ax, low, az + .12), p3(ax, low, tun - .9), p3(ax, low - .3, tun - .5),
    p3(ax, pit + 3.1, tun - .5)], .13, metal)
  for (const z of [396, 408, 420]) {
    fabric.rod(skins.iron, p3(ax, low + .1, mz(z)), p3(ax, crust, mz(z)), .012, { tint: iron }, 5)
    fabric.lathe(skins.rust, towards(p3(ax, low, mz(z)), p3(ax, low, mz(z) + 1)), [[.13, -.02], [.155, -.02], [.155, .02], [.13, .02]], 14,
      { tint: iron })
  }
}

// Great staves, as high as a house, round the store of brine on the terrace.
function greatVat(kit: Kit) {
  const { fabric, skins } = kit, { x: px, z: pz, radius, top } = vats.great
  const [x, z, r] = [mx(px), mz(pz), radius * .992], sides = 52
  for (let i = 0; i < sides; i++) {
    const [a, b] = [2 * Math.PI * i / sides, 2 * Math.PI * (i + 1) / sides]
    const on = (angle: number, y: number) => p3(x + r * Math.cos(angle), y, z - r * Math.sin(angle))
    fabric.quad(skins.grey, on(a, yard), on(b, yard), on(a, top), on(b, top),
      { tint: 0xe4ddd2, ground: [1.2, 1.2], eaves: top, shift: i * 2 * Math.PI * r / sides, lift: 0, grain: 7 })
  }
  const place = turned(p3(x, 0, z), 0)
  for (const y of [1.75, 2.8, 4, 5.3, 6.7, 8.2])
    fabric.lathe(skins.rust, place, [[r, y], [r + .06, y], [r + .06, y], [r + .06, y + .15], [r + .06, y + .15], [r, y + .15]], 72,
      { tint: 0x857b73 })
  // Each hoop is drawn tight at a joint of its own.
  const { between } = choices(px, pz)
  for (const y of [1.75, 2.8, 4, 5.3, 6.7, 8.2]) for (let k = 0; k < 4; k++) {
    const a = between(0, 1.2) + k * Math.PI / 2, f = new Frame(fabric, x, z, [Math.cos(a), -Math.sin(a)]).shifted(r + .09)
    f.box(skins.rust, 0, y + .075, 0, .5, .2, .1, { tint: 0x6e645c })
    for (const u of [-.32, .32])
      fabric.rod(skins.rust, f.at(u - .12, y + .075, .02), f.at(u + .12, y + .075, .02), .03, { tint: 0x9a8f85 }, 7)
  }
  // Salt hangs from the rim where it once ran over.
  const waves = [7, 12, 19, 31].map(n => [n, between(0, 6)] as const), columns = 181
  fabric.sheet(skins.crust, columns, 4, (column, row, p, n) => {
    const a = 2 * Math.PI * column / (columns - 1), t = 1 - row / 3
    const drop = .16 + .5 * Math.max(0, waves.reduce((sum, [k, phase], i) => sum + Math.sin(k * a + phase) * [.4, .36, .3, .22][i]!, 0))
    p.set(x + (r + (t < .4 ? .05 : .07 * (1 - t))) * Math.cos(a), top + .04 - t * drop,
      z - (r + (t < .4 ? .05 : .07 * (1 - t))) * Math.sin(a))
    n.set(Math.cos(a), t < .1 ? .8 : .15, -Math.sin(a)).normalize()
    return [a * r / skins.crust.tile, t * drop / skins.crust.tile]
  }, { cast: false })
  // A roof of iron sheets with a turret for the vapour.
  const out = r + .5, peak = top + 2.7
  for (let i = 0; i < 26; i++) {
    const [a, b] = [2 * Math.PI * i / 26, 2 * Math.PI * (i + 1) / 26],
      on = (angle: number) => p3(x + out * Math.cos(angle), top - .04, z - out * Math.sin(angle))
    fabric.quad(skins.tin, on(a), on(b), p3(x, peak, z), p3(x, peak, z), { tint: 0x9a938a, grain: 3, eaves: peak + 4 })
    fabric.quad(skins.timber, on(b), on(a), p3(x, top, z), p3(x, top, z), { tint: 0xb5a798, grain: 2 })
  }
  fabric.lathe(skins.timber, place, [[1, peak - .5], [1, peak + .9]], 16, { tint: beam })
  fabric.lathe(skins.tin, place, [[1.3, peak + .85], [0, peak + 1.6]], 16, { tint: 0x9a938a })
}

// The derrick over the old bore, of fir poles lashed together. One lamp burns
// at its head for the pilots.
function derrick(kit: Kit) {
  const { fabric, skins } = kit, [x, z] = [mx(630), mz(488)], high = 34, base = 5.4, tip = .95
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const
  const on = ([sx, sz]: readonly [number, number], y: number) => p3(x + sx * (base + (tip - base) * y / high), y,
    z + sz * (base + (tip - base) * y / high))
  const pole = (a: Vector3, b: Vector3, r: number) => fabric.rod(skins.timber, a, b, r, { tint: beam, step: 6 }, 6)
  const levels = [0, 5, 10, 14.8, 19.4, 23.8, 28, 31.4, high]
  for (const c of corners) for (const [dx, dz] of [[.17, 0], [-.1, .15], [-.1, -.15]] as const) {
    for (let i = 1; i < levels.length; i++)
      pole(on(c, levels[i - 1]!).add(p3(dx, 0, dz)), on(c, levels[i]! + .2).add(p3(dx * .85, 0, dz * .85)), .12)
  }
  for (const [i, c] of corners.entries()) {
    const next = corners[(i + 1) % 4]!
    for (let k = 1; k < levels.length; k++) {
      pole(on(c, levels[k]!), on(next, levels[k]!), .1)
      pole(on(c, levels[k - 1]!), on(next, levels[k]!), .055)
      pole(on(next, levels[k - 1]!), on(c, levels[k]!), .055)
    }
  }
  fabric.box(skins.timber, x, high + .1, z, 3.2, .16, 3.2, { tint: beam })
  railing(kit, [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5], [-1.5, -1.5]].map(([dx, dz]) => p3(x + dx!, high + .18, z + dz!)), 1,
    1.5, beam)
  for (const s of [-1, 1]) timber(kit, p3(x + s * .9, high, z), p3(x + s * .12, high + 1.7, z), .16, .16)
  wheel(kit, p3(x, high + 1.45, z), p3(0, 0, 1), .85, iron, 4)
  // Its stays run to the open ground in the east, and to the ridge of the shed.
  for (const a of [-1.15, -.3, .55, 1.4])
    fabric.rod(skins.iron, p3(x, high - .8, z), p3(x + Math.cos(a) * 21, 1, z + Math.sin(a) * 21), .02, { tint: iron, cast: false }, 5)
  for (const south of [500, 545]) fabric.rod(skins.iron, p3(x, high - .8, z), at(564, 8.5, south), .02, { tint: iron, cast: false }, 5)
  const lamp = p3(x, high + 2.6, z)
  fabric.rod(skins.iron, p3(x, high + 1.6, z), lamp, .02, { tint: iron, cast: false }, 5)
  kit.glow(lamp, .16, 0xffb45e)
}

// Narrow rails run from the winch down into the mine, with the rope between
// them on its rollers.
function haulage(kit: Kit) {
  const { fabric, skins } = kit, x = mx(438.3), gauge = .38
  const [z0, z1, z2, z3] = [mz(221), mz(245), mz(298), mz(311)], down = (ring - landing) / (z2 - z1)
  const y = (z: number) => z < z1 ? landing : z > z2 ? ring : landing + down * (z - z1)
  for (const s of [-1, 1]) for (const [a, b] of [[z0, z1], [z1, z2], [z2, z3]] as const)
    rail(kit, p3(x + s * gauge, y(a) + .062, a), p3(x + s * gauge, y(b) + .062, b))
  const count = Math.round((z3 - z0) / .58), { between } = choices(438, 221)
  for (let i = 0; i <= count; i++) {
    const z = z0 + (z3 - z0) * i / count
    fabric.box(skins.timber, x, y(z) - .004, z, 1.5 + between(-.08, .08), .06, .17, { tint: i % 4 ? 0xa89478 : 0x94826a, cast: false },
      between(-.03, .03), z > z1 && z < z2 ? -Math.atan(down) : 0)
  }
  // It leaves the drum low, so that nobody has to step over it.
  pipe(kit, [p3(x, landing + .68, mz(217)), p3(x, landing + .07, mz(221)), p3(x, landing + .06, z1 + .2), p3(x, ring + .1, z2),
    p3(x, ring + .1, z3)], .014, 0x9a9187, 'rust', 6)
  for (let i = 1; i < 6; i++) {
    const z = z1 + (z2 - z1) * i / 6
    fabric.lathe(skins.rust, turned(p3(x, y(z) + .06, z), 0, 0, Math.PI / 2), [[0, -.12], [.05, -.12], [.035, 0], [.05, .12], [0, .12]], 10,
      { tint: 0x9a9187, cast: false })
  }
  // A buffer at the end of the track.
  fabric.box(skins.timber, x, ring + .32, z3 + .1, 1.5, .26, .24, { tint: beam })
  for (const s of [-1, 1]) timber(kit, p3(x + s * .5, ring, z3 + .1), p3(x + s * .5, ring + .46, z3 + .1), .16, .16)
}

function rail({ fabric, skins }: Kit, a: Vector3, b: Vector3) {
  const way = b.clone().sub(a), length = way.length()
  way.normalize()
  const side = new Vector3().crossVectors(up, way).normalize(), top = new Vector3().crossVectors(way, side)
  const place = (rise: number) => new Matrix4().makeBasis(side, top, way).setPosition(a.clone().lerp(b, .5).addScaledVector(top, rise))
  fabric.bar(skins.rust, place(-.034), [.1, .012, length], { tint: 0x8d8178, cast: false })
  fabric.bar(skins.rust, place(-.005), [.018, .05, length], { tint: 0x8d8178, cast: false })
  fabric.bar(skins.steel, place(.024), [.05, .02, length], { tint: 0x9c9a96, cast: false })
}

// The great fan that drew the air out of the mine stands still at the end of
// the airway, behind a guard of rings.
function blower(kit: Kit) {
  const { fabric, skins } = kit, y = (fan.bottom + fan.top) / 2, z = (fan.z0 + fan.z1) / 2, r = 1.22
  const f = new Frame(fabric, fan.x1, z, [1, 0]), wide = fan.z1 - fan.z0
  // A square casing with a round mouth.
  const n = 32, on = (k: number, out: number, radius: number) => f.at(radius * Math.cos(2 * Math.PI * k / n),
    y + radius * Math.sin(2 * Math.PI * k / n), out)
  const edge = (k: number) => {
    const [c, s] = [Math.cos(2 * Math.PI * k / n), Math.sin(2 * Math.PI * k / n)],
      t = Math.min(wide / 2 / Math.abs(c || 1e-9), (fan.top - fan.bottom) / 2 / Math.abs(s || 1e-9))
    return f.at(c * t, y + s * t, 0)
  }
  for (let k = 0; k < n; k++) {
    fabric.quad(skins.steel, on(k, 0, r + .12), edge(k), on(k + 1, 0, r + .12), edge(k + 1), { tint: 0x8d9a97, grain: 10 })
  }
  const place = f.place(0, y, 0, Math.PI / 2)
  fabric.lathe(skins.steel, place, [[r, -.3], [r + .02, -.1], [r + .08, .03], [r + .14, .03], [r + .14, 0]].reverse() as [number, number][],
    40, { tint: 0xa3b0ac })
  fabric.lathe(skins.steel, place, [[r, -.3], [0, -.3]], 32, { tint: 0x1d1f1f })
  for (let b = 0; b < 8; b++) {
    const a = 2 * Math.PI * b / 8
    fabric.sheet(skins.steel, 4, 5, (column, row, p, normal) => {
      const t = row / 4, q = (column / 3 - .5) * (.42 + .2 * t), radius = .24 + (r - .28) * t, twist = .75 - .35 * t
      const [c, s] = [Math.cos(a), Math.sin(a)]
      const [u, v] = [c * radius - s * q * Math.cos(twist), s * radius + c * q * Math.cos(twist)]
      p.copy(f.at(u, y + v, -.16 + q * Math.sin(twist)))
      normal.copy(f.out).multiplyScalar(Math.cos(twist)).addScaledVector(f.right, s * Math.sin(twist) * .9).addScaledVector(up,
        -c * Math.sin(twist) * .9).normalize()
      return [column * .2, t]
    }, { tint: 0xb5b0a4 })
  }
  fabric.lathe(skins.steel, place, [[.27, -.24], [.27, -.06], [.2, .0], [0, .02]], 20, { tint: 0x8d9a97 })
  for (const radius of [.4, .68, .96, 1.24]) for (let k = 0; k < 28; k++)
    fabric.rod(skins.iron, on(k * n / 28, .05, radius), on((k + 1.05) * n / 28, .05, radius), .007, { tint: iron, cast: false }, 4)
  for (let k = 0; k < 6; k++)
    fabric.rod(skins.iron, on(k * n / 12, .056, 1.3), on(k * n / 12 + n / 2, .056, 1.3), .012, { tint: iron, cast: false }, 5)
  girder(kit, f.at(-wide / 2, fan.top - .06, -.02), f.at(wide / 2, fan.top - .06, -.02), .1, .12, 0x857b73)
}

// Last year's salt lies in the open beyond the fences, higher than they are.
function heaps(kit: Kit) {
  for (const [x, z, r, h] of [[212, 316, 14, 9.2], [128, 521, 13.5, 8.6], [282, 541, 12.5, 8.4], [716, 482, 12, 8.8],
    [420, 640, 15, 9.5]] as const)
    mound(kit, at(x, -.6, z), r, r * .93, h + .45, 0, 0xffffff, 14, true, 61)
}

// A tank on tall legs looks over the fence of the loading yard, where the
// attackers start.
function tower(kit: Kit) {
  const { fabric, skins } = kit, [x, z] = [mx(92), mz(354)], deck = 6.6, tank = deck + 2.9
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const
  const on = ([sx, sz]: readonly [number, number], y: number) => p3(x + sx * (2.1 - .62 * y / deck), y, z + sz * (2.1 - .62 * y / deck))
  for (const [i, c] of corners.entries()) {
    const next = corners[(i + 1) % 4]!
    timber(kit, on(c, -.2), on(c, deck), .26, .26)
    for (const [y0, y1] of [[.4, 3.3], [3.3, 6.2]] as const) {
      timber(kit, on(c, y1), on(next, y1), .16, .2)
      timber(kit, on(c, y0), on(next, y1), .09, .14)
      timber(kit, on(next, y0), on(c, y1), .09, .14)
    }
  }
  for (const o of [-1.3, -.45, .45, 1.3]) fabric.box(skins.timber, x + o, deck + .1, z, .18, .22, 4.1, { tint: beam })
  fabric.box(skins.timber, x, deck + .24, z, 4.1, .07, 4.1, { tint: 0xc9bba8 })
  const place = turned(p3(x, 0, z), 0)
  fabric.lathe(skins.grey, place, [[0, deck + .28], [1.72, deck + .28], [1.72, deck + .28], [1.72, deck + 1.2], [1.72, tank]], 40,
    { tint: 0xf1ebe1 })
  for (const y of [.55, 1.15, 1.8, 2.5])
    fabric.lathe(skins.rust, place, [[1.72, deck + y], [1.75, deck + y], [1.75, deck + y], [1.75, deck + y + .09], [1.75, deck + y + .09],
      [1.72, deck + y + .09]], 40, { tint: 0x857b73 })
  fabric.lathe(skins.tin, place, [[1.7, tank - .06], [2.05, tank - .06], [2.05, tank - .06], [1, tank + .62], [0, tank + 1.25]], 24,
    { tint: 0x9a938a })
  // Icicles of salt hang where its seams weep.
  const { between } = choices(92, 354)
  for (let i = 0; i < 46; i++) {
    const a = between(0, 2 * Math.PI), long = between(.12, .62), p = p3(x + 1.74 * Math.cos(a), deck + .29, z - 1.74 * Math.sin(a))
    fabric.rod(skins.crust, p.clone().setY(p.y - long), p, .006, { cast: false }, 5, between(4, 8))
  }
  pipe(kit, [p3(x, deck + .3, z), p3(x, .1, z)], .11, 0xb9b6ac)
}

export function plant(kit: Kit) {
  heaps(kit)
  tower(kit)
  store(kit)
  evaporators(kit)
  greatVat(kit)
  derrick(kit)
  haulage(kit)
  blower(kit)
}
