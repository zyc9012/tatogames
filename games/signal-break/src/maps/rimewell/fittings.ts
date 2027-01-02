import { Vector3 } from 'three'
import { choices } from '../choices.ts'
import { Frame } from '../fabric.ts'
import { flange, girder, pipe, towards, turned, wheel, type Kit } from './details.ts'
import { beam, dark, iron, linen, oak } from './finishes.ts'
import { manifold as bank } from './layout.ts'
import { mx, mz, scale, yard } from './plan.ts'

const p3 = (x: number, y: number, z: number) => new Vector3(x, y, z)
const at = (x: number, y: number, z: number) => p3(mx(x), y, mz(z))
const up = p3(0, 1, 0)
const brass = 0xd2ab62

const face = (kit: Kit, x: number, z: number, normal: readonly [number, number]) => new Frame(kit.fabric, mx(x), mz(z), normal)

// A round dial with a rim of brass or steel.
function dial({ fabric, skins }: Kit, f: Frame, u: number, y: number, r: number, marks: number, hands: readonly number[], rim = brass) {
  const place = f.place(u, y, 0, Math.PI / 2)
  fabric.lathe(skins.steel, place, [[r + .035, 0], [r + .035, .07], [r + .02, .085], [r, .085], [r, .06]], 36, { tint: rim })
  fabric.lathe(skins.glaze, place, [[r, .06], [0, .06]], 36, { tint: 0xf0ece0, cast: false })
  for (let i = 0; i < marks; i++) {
    const a = 2 * Math.PI * i / marks, long = i % 5 ? .05 : .11
    f.box(skins.iron, u + Math.sin(a) * r * (.93 - long / 2), y + Math.cos(a) * r * (.93 - long / 2), .063, .008 + r * .012, r * long, .004,
      { tint: dark, cast: false }, 0, -a)
  }
  for (const [i, a] of hands.entries())
    f.box(skins.iron, u + Math.sin(a) * r * .3, y + Math.cos(a) * r * .3, .068 + i * .004, .014 + r * .02, r * (.74 - i * .22), .005,
      { tint: dark, cast: false }, 0, -a)
}

// ---------------------------------------------------------------- the pithead

// Every miner hung a numbered tag here before going down. Two hooks are empty.
function tallies(kit: Kit) {
  const { fabric, skins } = kit, f = face(kit, 371.5, 382, [0, 1]), { chance, between } = choices(371, 382)
  const [wide, high, y] = [3.5, 1.62, 2.28]
  f.box(skins.timber, 0, y, .03, wide, high, .05, { tint: 0x4a4744 })
  for (const s of [-1, 1]) {
    f.box(skins.timber, 0, y + s * (high / 2 + .03), .04, wide + .18, .1, .09, { tint: beam })
    f.box(skins.timber, s * (wide / 2 + .04), y, .04, .1, high, .09, { tint: beam })
  }
  for (let row = 0; row < 9; row++) for (let column = 0; column < 20; column++) {
    const [u, v] = [-wide / 2 + .14 + (wide - .28) * column / 19, y + high / 2 - .12 - (high - .24) * row / 8]
    if (chance(.13)) continue
    fabric.lathe(skins.steel, f.place(u + between(-.006, .006), v - .02, .058, Math.PI / 2 + between(-.12, .05)),
      [[.03, 0], [.03, .005], [0, .006]], 9, { tint: chance(.12) ? 0xb9b9b4 : brass, cast: false })
  }
  dial(kit, f, 0, 4.05, .42, 60, [2.62, 5.1], 0x6a6762)
}

// The weighbridge outside is read in here, on a dial as tall as a man's arm.
function scales(kit: Kit) {
  const { fabric, skins } = kit, f = face(kit, 339.5, 402.5, [-1, 0])
  f.box(skins.timber, 0, 1.28, .16, .62, 2.56, .32, { tint: 0xbca78c })
  f.box(skins.timber, 0, .1, .18, .74, .2, .38, { tint: beam })
  f.box(skins.timber, 0, 2.6, .17, .74, .12, .38, { tint: beam })
  dial(kit, f.shifted(.32), 0, 2.02, .27, 40, [.9])
  dial(kit, f.shifted(.04), 0, 3.3, .5, 50, [.9])
  for (const u of [-.06, .06]) fabric.rod(skins.steel, f.at(u, 2.6, .12), f.at(u, 2.86, .1), .012, { tint: brass, cast: false }, 6)
  // Pigeonholes for the papers of each load.
  const g = face(kit, 339.5, 409.2, [-1, 0])
  g.box(skins.timber, 0, 1.95, .02, 1.1, 1.1, .03, { tint: 0xb7a48a })
  for (let i = 0; i <= 5; i++) g.box(skins.timber, -.55 + 1.1 * i / 5, 1.95, .13, .02, 1.1, .22, { tint: oak })
  for (let i = 0; i <= 4; i++) g.box(skins.timber, 0, 1.4 + 1.1 * i / 4, .13, 1.12, .02, .23, { tint: oak })
  const { chance, between } = choices(339, 409)
  for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) if (chance(.7))
    g.box(skins.cloth, -.44 + .22 * i, 1.43 + .275 * k + .04, .13, .17, between(.02, .1), .19, { tint: linen, cast: false })
}

// Dispatch: a plan of the mine with a lamp for each working, and telephones.
function dispatch(kit: Kit) {
  const { fabric, skins } = kit, f = face(kit, 366.5, 372, [-1, 0]), [wide, high, y] = [3.3, 1.7, 2.35]
  f.box(skins.steel, 0, y, .025, wide, high, .04, { tint: 0xf1ece0 })
  for (const s of [-1, 1]) {
    f.box(skins.timber, 0, y + s * (high / 2 + .02), .035, wide + .14, .07, .07, { tint: beam })
    f.box(skins.timber, s * (wide / 2 + .02), y, .035, .07, high, .07, { tint: beam })
  }
  const line = (u0: number, v0: number, u1: number, v1: number) =>
    f.box(skins.steel, (u0 + u1) / 2, y + (v0 + v1) / 2, .048, Math.hypot(u1 - u0, v1 - v0) + .022, .022, .004,
      { tint: 0x54616c, cast: false }, 0, Math.atan2(v1 - v0, u1 - u0))
  // The roads below, drawn as they are: haulage way, chamber, tunnels and airway.
  for (const [a, b, c, d] of [[-.35, .7, -.35, .3], [-.62, .3, -.08, .3], [-.62, .3, -.62, -.35], [-.08, .3, -.08, -.35],
    [-.62, -.35, -.08, -.35], [-.08, .02, .55, .02], [.55, .02, .55, .32], [.55, .32, .1, .32], [.3, .02, .3, -.62],
    [.3, -.62, 1.02, -.62], [.3, -.34, -1.1, -.34], [-1.1, -.34, -1.1, -.6], [1.02, -.62, 1.02, -.3],
    [-1.42, .5, -1.1, .62], [-1.1, .62, -.35, .7], [1.02, -.3, 1.4, -.18]] as const) line(a, b, c, d)
  for (const [u, v, tint] of [[-.35, .3, 0x5fae8d], [-.62, -.1, 0xd99a4a], [-.08, .02, 0x5fae8d], [.55, .32, 0x5fae8d],
    [.3, -.34, 0xd99a4a], [-1.1, -.6, 0x5fae8d], [1.02, -.62, 0x5fae8d], [1.4, -.18, 0xb8483a]] as const)
    fabric.lathe(skins.glow, f.place(u, y + v, .05, Math.PI / 2), [[.026, 0], [.02, .02], [0, .026]], 9, { tint, cast: false })

  // Telephones along the window, one for each level of the mine.
  const g = face(kit, 341, 367.5, [1, 0])
  for (let i = 0; i < 4; i++) {
    const u = -1.05 + i * .7
    g.box(skins.steel, u, 1.0, .45, .26, .16, .24, { tint: 0x33302e }, -.3)
    fabric.rod(skins.steel, g.at(u - .13, 1.12, .43), g.at(u + .13, 1.12, .43), .024, { tint: 0x33302e, cast: false }, 8)
    for (const s of [-1, 1])
      fabric.lathe(skins.steel, turned(g.at(u + s * .12, 1.085, .43), 0), [[.034, 0], [.034, .035], [0, .04]], 9,
        { tint: 0x33302e, cast: false })
    fabric.lathe(skins.steel, g.place(u, 1.0, .575, Math.PI / 2 - .3), [[.05, 0], [.05, .012], [0, .014]], 14, { tint: brass, cast: false })
  }
}

// Three bores from the yard to the bottom, set up on the wall as they came out.
function bores(kit: Kit) {
  const { fabric, skins } = kit, tones = [0xefebe2, 0xc9c1b2, 0x8f8779, 0xa5785f, 0xf4f1ea, 0x6f6c68, 0xb79f86]
  const f = face(kit, 388, 339.5, [0, 1])
  for (const [i, u] of [-3.75, -3.4, -3.05].entries()) {
    const { between, pick } = choices(u, i)
    f.box(skins.timber, u, 1.62, .03, .3, 3.1, .05, { tint: beam })
    for (const s of [-1, 1]) f.box(skins.timber, u + s * .13, 1.62, .1, .03, 3.1, .12, { tint: beam })
    for (let y = .16; y < 3.1;) {
      const to = Math.min(3.14, y + between(.08, .42))
      fabric.rod(skins.crust, f.at(u, y, .12), f.at(u, to - .008, .12), .085, { tint: pick(tones), cast: false }, 12)
      y = to
    }
  }
}

// Brine pipes over the vats of the settling room, with a tap above each.
function settling(kit: Kit) {
  const { fabric, skins } = kit, y = 2.9
  pipe(kit, [at(341.4, y, 455.4), at(396.6, y, 455.4)], .09, 0xa99c90, 'rust')
  for (const x of [361, 379]) {
    pipe(kit, [at(x, y, 455.4), at(x, y, 448), at(x, 2.35, 448)], .06, 0xa99c90, 'rust')
    flange(kit, at(x, y, 455.4).add(p3(.3, 0, 0)), p3(1, 0, 0), .09)
    wheel(kit, at(x, y + .24, 451), up, .15)
    fabric.rod(skins.steel, at(x, y, 451), at(x, y + .24, 451), .022, { tint: 0x8a857e }, 6)
  }
  for (const x of [346, 370, 392]) {
    girder(kit, at(x, y - .16, 457.5), at(x, y - .16, 454), .07, .09)
    fabric.rod(skins.rust, at(x, y - .12, 455.4), at(x, y - .06, 455.4), .1, { tint: 0x857b73 }, 8)
  }
}

// ---------------------------------------------------------------- the hall

// The booth by the wall watches over the pans: a radio, jars of brine and a
// lamp behind its glass.
function assay(kit: Kit) {
  const { fabric, skins } = kit, f = face(kit, 399, 420, [1, 0]), { between, pick, chance } = choices(399, 420)
  for (const y of [1.55, 1.95, 2.35]) f.box(skins.timber, 0, y, .13, 3.4, .03, .24, { tint: oak })
  for (const u of [-1.68, 0, 1.68]) f.box(skins.timber, u, 1.9, .1, .04, 1, .2, { tint: beam })
  for (const y of [1.55, 1.95, 2.35]) for (let u = -1.55; u < 1.6; u += between(.11, .2)) {
    if (chance(.12) || Math.abs(u) < .07) continue
    const [r, h] = [between(.035, .055), between(.12, .2)]
    fabric.lathe(skins.glaze, turned(f.at(u, y + .015, .13), 0), [[r * .9, 0], [r, .01], [r, h * .68], [r * .45, h * .82], [r * .45, h],
      [0, h]], 9, { tint: pick([0xc9d6cf, 0x7a5a3c, 0xe3e0d4, 0x9fb7ad, 0x5c4433]), cast: false })
  }
  // The set with its dials, on the bench below.
  f.box(skins.steel, .9, 1.06, .5, .62, .32, .34, { tint: 0x67726c })
  for (const u of [.72, .92])
    fabric.lathe(skins.glaze, f.place(u, 1.1, .67, Math.PI / 2), [[.06, 0], [.06, .012], [0, .012]], 14, { tint: 0xe9d9a8, cast: false })
  for (const u of [1.05, 1.14])
    fabric.lathe(skins.iron, f.place(u, 1.02, .67, Math.PI / 2), [[.025, 0], [.025, .02], [0, .02]], 10, { tint: dark, cast: false })
  // A balance under its glass.
  f.box(skins.timber, -.9, .93, .5, .5, .05, .3, { tint: beam })
  fabric.rod(skins.steel, f.at(-.9, .95, .5), f.at(-.9, 1.3, .5), .012, { tint: brass, cast: false }, 7)
  fabric.rod(skins.steel, f.at(-1.09, 1.28, .5), f.at(-.71, 1.3, .5), .008, { tint: brass, cast: false }, 6)
  for (const [s, y] of [[-1, 1.05], [1, 1.07]] as const) {
    fabric.lathe(skins.steel, turned(f.at(-.9 + s * .19, y, .5), 0), [[0, 0], [.05, .012], [.052, .02]], 12, { tint: brass, cast: false })
    for (const o of [-1, 1])
      fabric.rod(skins.iron, f.at(-.9 + s * .19, y + .22, .5), f.at(-.9 + s * .19, y + .02, .5 + o * .05), .003,
        { tint: dark, cast: false }, 3)
  }

  // Windows on the two sides that look into the hall.
  for (const [x, z, n, wide] of [[421, 418, [1, 0], 3.2], [412.5, 438.5, [0, 1], 2.4]] as const) {
    const g = face(kit, x, z, n)
    g.pane(skins.glow, 0, 1.72, .008, wide, 1.1, { tint: 0x9b7c58 })
    const count = Math.round(wide / .55)
    for (let i = 0; i <= count; i++) g.bar(skins.steel, -wide / 2 + wide * i / count, 1.72, .01, i % count ? .024 : .045, 1.1, .03, iron)
    for (const y of [1.19, 1.72, 2.25]) g.bar(skins.steel, 0, y, .01, wide, y === 1.72 ? .024 : .045, .026, iron)
    g.box(skins.timber, 0, 1.12, .06, wide + .3, .09, .16, { tint: beam })
    g.box(skins.timber, 0, 2.32, .04, wide + .24, .1, .1, { tint: beam })
  }
}

// A chain hoist waits on its rail above the open floor.
function hoist(kit: Kit) {
  const { fabric, skins } = kit, x = mx(446)
  girder(kit, at(446, 7.8, 340), at(446, 7.8, 467), .16, .26, 0x9a8f85)
  const z = mz(426)
  fabric.box(skins.steel, x, 7.5, z, .34, .34, .56, { tint: 0xa8894e })
  fabric.lathe(skins.steel, turned(p3(x, 7.32, z), 0, Math.PI / 2), [[0, -.3], [.13, -.3], [.13, .3], [0, .3]], 12, { tint: iron })
  for (const o of [-.06, .06]) fabric.rod(skins.iron, p3(x + o, 7.3, z), p3(x + o, 5.05, z), .011, { tint: iron, step: 9 }, 5)
  fabric.box(skins.rust, x, 4.95, z, .16, .24, .12, { tint: 0x857b73 })
  const hook = Array.from({ length: 9 }, (_, i) => p3(x, 4.7 + .09 * Math.sin(-Math.PI * .4 + i * .52),
    z + .09 * Math.cos(-Math.PI * .4 + i * .52)))
  fabric.rod(skins.iron, p3(x, 4.84, z), p3(x, 4.76, z), .018, { tint: iron, cast: false }, 6)
  for (let i = 1; i < hook.length; i++) fabric.rod(skins.iron, hook[i - 1]!, hook[i]!, .018, { tint: iron, cast: false }, 6)
}

// Pipes and valves crowd the wall beside the door below the gallery. The
// largest goes on along a joist to the basin in the changing room. None may
// cross the way through, since everybody would take it for a barrier.
function manifold(kit: Kit) {
  const { fabric, skins } = kit, { x0, x1, z, pipes } = bank, middle = (x0 + x1) / 2
  const f = face(kit, middle, z, [0, 1]), end = (x1 - middle) * scale, along = (499 - middle) * scale
  const [[high, r, out], ...rest] = pipes
  pipe(kit, [f.at(end, high, out), f.at(along, high, out), f.at(along, 2.93, out), at(499, 2.93, 371)], r, 0xb9b6ac, 'steel', 14)
  for (const south of [348, 357, 366]) flange(kit, at(499, 2.93, south), p3(0, 0, 1), r)
  for (const [y, r, out] of rest) {
    pipe(kit, [f.at(-end + .05, y, 0), f.at(-end + .05, y, out), f.at(end - .2, y, out), f.at(end - .2, y, 0)], r, 0xa8a094, 'steel', 14)
  }
  for (const [y, r, out] of pipes) {
    for (const u of [-1.6, .2, 1.95]) flange(kit, f.at(u, y, out), f.right, r)
    for (const u of [-1.85, .42, 2.1]) f.box(skins.rust, u, y - r - .04, out / 2, .06, .07, out + .06, { tint: 0x857b73 })
  }

  for (const [i, u] of [-1.25, -.45, .85, 1.6].entries()) {
    pipe(kit, [f.at(u, 2.12, .22), f.at(u, .5, .24)], .055, 0xa8a094)
    const y = 1.18 + (i % 2) * .14
    fabric.lathe(skins.steel, turned(f.at(u, y - .1, .23), 0), [[.055, 0], [.1, .03], [.1, .17], [.055, .2]], 12, { tint: 0x7d8b88 })
    fabric.rod(skins.steel, f.at(u, y, .28), f.at(u, y, .46), .02, { tint: 0x8a857e }, 6)
    wheel(kit, f.at(u, y, .47), f.out, .15)
  }
  for (const u of [-.02, 1.22]) dial(kit, f.shifted(.33), u, 1.62, .09, 20, [u * 2 + .4])
}

// ---------------------------------------------------------------- the changing room

const garments = [0x5b6067, 0x716a5c, 0x86837b, 0x5a5e57, 0x826d57, 0x5f5e60, 0x707173, 0x9a9588] as const

// A coat on its hook, a tube of cloth with folds towards the hem.
function coat(kit: Kit, p: Vector3, yaw: number, tint: number, long: number, wide: number, seed: number) {
  const { fabric, skins } = kit, columns = 13, rows = 6, turn = turned(p, yaw)
  const on = (a: number, t: number) => {
    const w = wide * (.62 + .38 * Math.min(1, t * 6)) * (1 - .1 * Math.sin(Math.PI * Math.min(1, t * 1.6)))
      * (1 + .3 * Math.max(0, t - .45))
    const fold = 1 + .15 * t * Math.sin(5 * a + seed) + .06 * t * Math.sin(9 * a + seed * 2)
    return p3(w * Math.cos(a) * fold, -long * t, -(.085 + .055 * t) * Math.sin(a) * fold)
  }
  fabric.sheet(skins.cloth, columns, rows, (column, row, q, n) => {
    const a = 2 * Math.PI * column / (columns - 1), t = 1 - row / (rows - 1)
    q.copy(on(a, t)).applyMatrix4(turn)
    const across = on(a + .15, t).sub(on(a - .15, t)), rise = on(a, Math.max(0, t - .08)).sub(on(a, Math.min(1, t + .08)))
    n.crossVectors(across, rise).normalize().transformDirection(turn)
    return [a * .16 / .55, t * long / .55]
  }, { tint, cast: false })
  for (const s of [-1, 1]) {
    const arm = [p3(s * wide * .82, -.04, 0), p3(s * (wide + .05), -.27, .012 * Math.sin(seed)),
      p3(s * (wide + .045), -.5, .05 * Math.sin(seed + s)), p3(s * (wide + .02), -.69, .06 * Math.sin(seed * 2 + s))]
      .map(q => q.applyMatrix4(turn))
    for (let i = 1; i < arm.length; i++) fabric.rod(skins.cloth, arm[i - 1]!, arm[i]!, .066 - i * .004, { tint, cast: false }, 7)
  }
}

function boots(kit: Kit, x: number, y: number, z: number, yaw: number) {
  const { fabric, skins } = kit, f = new Frame(fabric, x, z, [Math.sin(yaw), Math.cos(yaw)]), tint = 0x3a3b36
  for (const s of [-1, 1]) {
    fabric.lathe(skins.iron, turned(f.at(s * .07, y, 0), yaw), [[.05, .02], [.055, .1], [.05, .18], [.062, .36], [.062, .36], [.052, .36]],
      9, { tint })
    f.box(skins.iron, s * .07, y + .045, .06, .095, .09, .25, { tint })
  }
}

export function helmet({ fabric, skins }: Kit, x: number, y: number, z: number, yaw: number, tint: number) {
  const place = turned(p3(x, y, z), yaw)
  fabric.lathe(skins.glaze, place, [[.19, .012], [.155, .02], [.15, .06], [.125, .115], [.07, .15], [0, .16]], 16, { tint })
  const lamp = p3(0, .085, .14).applyMatrix4(place)
  fabric.lathe(skins.steel, towards(lamp, p3(0, .085, .3).applyMatrix4(place)), [[.03, -.02], [.036, .02], [.03, .03], [0, .03]], 10,
    { tint: 0xd5d2c8, cast: false })
}

// The shift hoisted its clothes to the ceiling, where the warm air dried them.
function lockers(kit: Kit) {
  const { fabric, skins } = kit, { between, pick, chance } = choices(480, 373), top = 6.0
  for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) {
    const [x, z] = [mx(483.5) + i * .96, mz(375.6) + j * 1.02]
    if (chance(.12)) continue
    // The two lamps hang between them.
    if ([488, 508].some(u => Math.hypot(x - mx(u), z - mz(384)) < .55)) continue
    const y = between(4.62, 5.2)
    fabric.rod(skins.iron, p3(x, y + .11, z), p3(x, top, z), .006, { tint: iron, cast: false, step: 9 }, 4)
    for (const s of [-1, 1]) fabric.rod(skins.iron, p3(x, y + .11, z), p3(x + s * .2, y + .01, z), .006, { tint: iron, cast: false }, 4)
    const yaw = between(-.9, .9), tint = pick(garments), seed = between(0, 6)
    if (chance(.84)) coat(kit, p3(x, y, z), yaw, tint, between(.82, 1.06), between(.22, .26), seed)
    else for (const s of [-1, 1]) {
      const leg = [p3(s * .08, 0, 0), p3(s * .1, -.45, .01), p3(s * .095, -.92, .02)].map(q => q.applyMatrix4(turned(p3(x, y, z), yaw)))
      for (let k = 1; k < 3; k++) fabric.rod(skins.cloth, leg[k - 1]!, leg[k]!, .085, { tint, cast: false }, 8)
    }
    if (chance(.35)) boots(kit, x + .05, y - 1.38, z + .1, yaw)
  }
  for (let j = 0; j < 5; j++) fabric.box(skins.rust, mx(499.6), top + .02, mz(375.6) + j * 1.02, 8.6, .05, .07, { tint: 0x857b73 })
  // Their chains end on the wall, each with the number of its owner.
  const f = face(kit, 490, 373, [0, 1])
  for (const y of [1.42, 2.12]) f.box(skins.rust, 0, y, .07, 4.2, .07, .06, { tint: 0x857b73 })
  for (let i = 0; i < 17; i++) {
    const u = -2 + i * .25
    fabric.rod(skins.iron, f.at(u, 1.44, .11), f.at(u, 6.3, .11), .006, { tint: iron, cast: false, step: 9 }, 4)
    fabric.lathe(skins.steel, f.place(u, 1.72, .115, Math.PI / 2), [[.032, 0], [.032, .005], [0, .006]], 10, { tint: brass, cast: false })
  }
  for (const [i, x] of [485.4, 487.6, 489.8, 492.6].entries())
    helmet(kit, mx(x), yard + .462, mz(393.4), Math.PI + (i % 3 - 1) * .4, [0xd9d3c2, 0xb58a4a, 0xd9d3c2, 0x6f7f93][i]!)
  boots(kit, mx(494), 0, mz(391.6), 2.7)
  boots(kit, mx(502.4), 0, mz(393.7), 3.3)
  boots(kit, mx(483.6), 0, mz(380), 1.4)
}

// ---------------------------------------------------------------- passages, porch and shed

function hooks(kit: Kit, f: Frame, count: number, step: number, y: number) {
  const { fabric, skins } = kit
  f.box(skins.timber, 0, y, .02, count * step + .2, .13, .035, { tint: oak })
  for (let i = 0; i < count; i++) {
    const u = -(count - 1) * step / 2 + i * step
    fabric.rod(skins.iron, f.at(u, y, .035), f.at(u, y - .02, .13), .008, { tint: dark, cast: false }, 5)
    fabric.rod(skins.iron, f.at(u, y - .02, .13), f.at(u, y + .035, .15), .008, { tint: dark, cast: false }, 5)
  }
}

// Helmets in the west passage, and a row of fire buckets in the east one.
function corridors(kit: Kit) {
  const { fabric, skins } = kit, f = face(kit, 379, 318, [1, 0])
  hooks(kit, f, 10, .42, 1.85)
  for (const i of [0, 1, 3, 4, 5, 7, 9]) {
    const p = f.at(-1.89 + i * .42, 1.79, .14)
    const place = turned(p, f.yaw, 1.2)
    fabric.lathe(skins.glaze, place, [[.19, .012], [.155, .02], [.15, .06], [.125, .115], [.07, .15], [0, .16]], 14,
      { tint: [0xd9d3c2, 0xb58a4a, 0x6f7f93][i % 3]! })
  }
  const g = face(kit, 500.5, 316, [-1, 0])
  hooks(kit, g, 6, .5, 1.62)
  for (let i = 0; i < 6; i++) {
    const p = g.at(-1.25 + i * .5, 1.22, .19)
    fabric.lathe(skins.steel, turned(p, 0), [[.1, 0], [.14, .27], [.15, .27], [.15, .285], [.135, .285], [.13, .24]], 14,
      { tint: 0x96493b })
    fabric.lathe(skins.crust, turned(p, 0), [[.13, .235], [0, .25]], 14, { tint: 0xd0c5b2, cast: false })
    for (const s of [-1, 1])
      fabric.rod(skins.iron, p.clone().add(p3(0, .28, s * .135)), g.at(-1.25 + i * .5, 1.6, .13), .006, { tint: iron, cast: false }, 4)
  }
  // Cables on brackets.
  for (const [y, tint] of [[2.62, 0x3a3936], [2.74, 0x4a4845], [2.86, 0x3a3936]] as const)
    for (let i = 0; i < 6; i++) {
      const z = (k: number) => 296 + 40 * k / 6
      fabric.rod(skins.iron, at(500.5, y, z(i)).add(p3(-.1, 0, 0)), at(500.5, y - .05, (z(i) + z(i + 1)) / 2).add(p3(-.1, 0, 0)), .018,
        { tint, cast: false }, 5)
      fabric.rod(skins.iron, at(500.5, y - .05, (z(i) + z(i + 1)) / 2).add(p3(-.1, 0, 0)), at(500.5, y, z(i + 1)).add(p3(-.1, 0, 0)), .018,
        { tint, cast: false }, 5)
    }
}

// Shovels and long rakes for the pans lean in the porch.
function tools(kit: Kit) {
  const { fabric, skins } = kit, f = face(kit, 440, 500.5, [0, -1])
  for (const [i, u] of [-4.1, -3.75, -3.4, 3.35, 3.7, 4.05].entries()) {
    const [foot, top] = [f.at(u, .02, .34), f.at(u + .04 * (i % 3 - 1), 1.72, .07)]
    fabric.rod(skins.timber, foot.clone().setY(.3), top, .019, { tint: 0xd8c4a6 }, 7)
    if (i % 2) {
      f.box(skins.timber, u, .16, .33, .44, .1, .03, { tint: 0xb9a78f }, -.18)
    } else {
      f.box(skins.steel, u, .19, .33, .25, .32, .014, { tint: 0x8d8b86 }, -.2)
    }
  }
  f.box(skins.timber, 0, 1.5, .05, 9, .09, .07, { tint: beam })
}

// The platform scale of the shed, with a load of numbers chalked beside it,
// and a hoist rail to the door.
function loading(kit: Kit) {
  const { fabric, skins } = kit, f = face(kit, 596.5, 523.4, [-1, 0])
  f.box(skins.timber, 0, 2, .03, 1.9, 1.3, .04, { tint: 0x45484a })
  for (const s of [-1, 1]) {
    f.box(skins.timber, 0, 2 + s * .67, .04, 2, .07, .07, { tint: beam })
    f.box(skins.timber, s * .97, 2, .04, .07, 1.3, .07, { tint: beam })
  }
  // Tallies in fives: the bags of the last night shift.
  for (let row = 0; row < 5; row++) for (let i = 0; i < 5 - (row === 4 ? 2 : 0); i++) for (let k = 0; k < 5; k++) {
    const [u, y] = [-.78 + i * .34, 2.46 - row * .22]
    if (k < 4) f.box(skins.steel, u + k * .042, y, .053, .009, .13, .002, { tint: 0xdedace, cast: false }, 0, .06 * (k % 3 - 1))
    else f.box(skins.steel, u + .063, y, .054, .19, .009, .002, { tint: 0xdedace, cast: false }, 0, .5)
  }
  girder(kit, at(564.5, 5.55, 484.5), at(564.5, 5.55, 560.6), .15, .24, 0x9a8f85)
  fabric.box(skins.steel, mx(564.5), 5.28, mz(530), .3, .3, .5, { tint: 0xa8894e })
  for (const o of [-.05, .05])
    fabric.rod(skins.iron, p3(mx(564.5) + o, 5.14, mz(530)), p3(mx(564.5) + o, 3.6, mz(530)), .01, { tint: iron, step: 9 }, 5)
  fabric.box(skins.rust, mx(564.5), 3.5, mz(530), .14, .22, .11, { tint: 0x857b73 })
  // The plate of the scale lies level with the floor.
  fabric.box(skins.steel, mx(557), .008, mz(505), 2.6, .02, 2, { tint: 0x8c8982, cast: false })
  for (const s of [-1, 1]) {
    fabric.box(skins.rust, mx(557), .012, mz(505) + s * 1.02, 2.7, .024, .06, { tint: 0x6e645c, cast: false })
    fabric.box(skins.rust, mx(557) + s * 1.32, .012, mz(505), .06, .024, 2, { tint: 0x6e645c, cast: false })
  }
}

// A bell beside the lane tells the man at the winch when to haul.
function bell(kit: Kit) {
  const { fabric, skins } = kit, g = face(kit, 402, 312.6, [1, 0])
  fabric.lathe(skins.steel, turned(g.at(0, 2.05, .2), 0), [[.13, 0], [.12, .03], [.085, .12], [.05, .17], [0, .185]], 16, { tint: brass })
  fabric.rod(skins.iron, g.at(0, 2.24, .2), g.at(0, 2.3, 0), .012, { tint: iron, cast: false }, 5)
  fabric.rod(skins.cloth, g.at(0, 2.05, .2), g.at(.02, 1.45, .2), .009, { tint: linen, cast: false }, 5)
}

// Salt that the wind has swept against the walls.
export const drifts: readonly (readonly [x: number, z: number, rx: number, rz: number, h: number, base?: number])[] = [
  [404, 495, 1.5, 2.2, .3], [347, 462, 1.7, 1, .28], [467, 477, 1.2, 1, .26], [483, 412, .8, 2.4, .24], [583, 462, .8, 2.4, .28],
  [330, 341, 1.4, .9, .26],
  [104, 404.5, 2.2, .9, .3], [51, 431, .9, 2.1, .3], [186, 427, .8, 1.6, .22], [497, 573, 2.2, 1, .3], [548, 400, 1, 1.8, .3, 1.2],
  [742, 376, .9, 2, .3, 1.2], [650, 341, 2, .8, .26, 1.2],
  [296, 451, 1.8, .8, .28], [536, 392, .8, 1.4, .2],
]

export function fittings(kit: Kit) {
  tallies(kit)
  scales(kit)
  dispatch(kit)
  bores(kit)
  settling(kit)
  assay(kit)
  hoist(kit)
  manifold(kit)
  lockers(kit)
  corridors(kit)
  tools(kit)
  loading(kit)
  bell(kit)
}
