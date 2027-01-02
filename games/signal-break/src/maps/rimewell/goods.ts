import { BufferGeometry, Float32BufferAttribute, Matrix4, Quaternion, Vector3 } from 'three'
import { spotOf, type Spot } from '../bodies.ts'
import { choices } from '../choices.ts'
import { crate } from '../crates.ts'
import { Frame, type Paint } from '../fabric.ts'
import { bolts, girder, pipe, turned, wheel, type Kit } from './details.ts'
import { beam, dark, iron, linen, oak, ochre } from './finishes.ts'
import { props, type PropKind } from './layout.ts'

export interface Place extends Spot { frame: Frame }

const wood = [0xe9d8bf, 0xdac7ab, 0xf2e4cd] as const
const up = new Vector3(0, 1, 0)

function cases({ skins }: Kit, s: Place) {
  const { pick, between } = choices(s.x, s.z)
  const across = Math.max(1, Math.round(s.w / 2.3)), layers = s.h > 1.75 ? 2 : 1
  for (let k = 0; k < layers; k++) for (let i = 0; i < across; i++) {
    const [w, h] = [s.w / across, s.h / layers]
    crate(skins.plank, s.frame, -s.w / 2 + w * (i + .5), s.y + k * h, 0, w - (k ? .05 : .01), h - .004, s.d - (k ? .05 : .01), pick(wood),
      k ? between(-.02, .02) : 0, 0xf6e7cf)
  }
}

// A filled bag, one metre in each direction from its middle.
const bag = (() => {
  const columns = 13, rows = 7, position: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = []
  const bulge = (v: number) => Math.sign(v) * Math.abs(v) ** .4
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    const a = 2 * Math.PI * column / (columns - 1), b = Math.PI * (row / (rows - 1) - .5)
    const [cx, cy, cz] = [Math.cos(b) ** .45 * bulge(Math.cos(a)), Math.sin(b), Math.cos(b) ** .45 * bulge(-Math.sin(a))]
    const crease = 1 - .05 * Math.sin(5 * a) * Math.cos(b)
    position.push(cx * crease, cy * (1 - .16 * cx * cx), cz * crease)
    normal.push(cx * .35, cy, cz * .35)
    uv.push(a * .4, b * .35)
    if (row === rows - 1 || column === columns - 1) continue
    const q = row * columns + column
    index.push(q, q + 1, q + columns, q + 1, q + columns + 1, q + columns)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  return geometry
})()

// Bags of salt in layers on a pallet.
function sacks({ fabric, skins }: Kit, s: Place) {
  const { between, pick } = choices(s.x, s.z)
  const foot = .12, nx = Math.max(1, Math.round(s.w / .78)), nz = Math.max(1, Math.round(s.d / .52))
  const layers = Math.max(1, Math.round((s.h - foot) / .175)), each = (s.h - foot) / layers
  for (const o of [-1, 0, 1]) s.frame.box(skins.plank, 0, s.y + .045, o * (s.d / 2 - .08), s.w - .03, .09, .1, { tint: wood[1] })
  const boards = Math.max(3, Math.round(s.w / .19))
  for (let i = 0; i < boards; i++)
    s.frame.box(skins.plank, -s.w / 2 + s.w * (i + .5) / boards, s.y + .105, 0, .125, .026, s.d - .02, { tint: pick(wood) })
  const size = new Vector3(s.w / nx * .515, each * .6, s.d / nz * .52)
  for (let k = 0; k < layers; k++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    // Nobody sees the bags inside a pile.
    if (k < layers - 1 && i > 0 && i < nx - 1 && j > 0 && j < nz - 1) continue
    const at = s.frame.at(-s.w / 2 + s.w * (i + .5) / nx + between(-.02, .02), s.y + foot + each * (k + .48),
      -s.d / 2 + s.d * (j + .5) / nz + between(-.015, .015))
    const turn = new Quaternion().setFromAxisAngle(up, s.yaw + between(-.05, .05))
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), between(-.04, .04)))
    fabric.add(skins.cloth, bag, new Matrix4().compose(at, turn, size), { tint: pick([linen, 0xdbd5c6, 0xf1ede1]) })
  }
}

// Freight containers, sun-bleached to near grey.
const coats = [[0x9c9f98, 0x74776f], [0x98807a, 0x735f59], [0xc4bdb0, 0x958f84]] as const
function container(kit: Kit, s: Place, i: number) {
  const { fabric, skins } = kit
  // Work along its length, with the doors at the right end.
  const turn = s.d > s.w
  const f = turn ? new Frame(fabric, s.x, s.z, [s.frame.right.x, s.frame.right.z]) : s.frame
  const [w, d] = turn ? [s.d, s.w] : [s.w, s.d], small = s.h < 2
  const [coat, edge] = small ? [0xa9a79f, 0x7d7b75] : coats[i % coats.length]!
  const post: Paint = { tint: edge }
  f.block(skins.tin, 0, s.y + s.h / 2, 0, w - .06, s.h - .12, d - .06, { tint: coat, ground: [s.y, s.y], eaves: s.y + s.h, grain: 8 }, 'tb')
  fabric.quad(skins.tin, f.at(-w / 2 + .02, s.y + s.h - .02, d / 2 - .02), f.at(w / 2 - .02, s.y + s.h - .02, d / 2 - .02),
    f.at(-w / 2 + .02, s.y + s.h - .02, -d / 2 + .02), f.at(w / 2 - .02, s.y + s.h - .02, -d / 2 + .02),
    { tint: coat, grain: 8, turn: true })
  for (const u of [-1, 1])
    for (const o of [-1, 1]) f.box(skins.steel, u * (w / 2 - .06), s.y + s.h / 2, o * (d / 2 - .06), .12, s.h, .12, post)
  for (const o of [-1, 1]) for (const y of [.07, s.h - .06]) f.box(skins.steel, 0, s.y + y, o * (d / 2 - .05), w - .2, .12, .1, post)
  for (const u of [-1, 1]) for (const y of [.07, s.h - .06]) f.box(skins.steel, u * (w / 2 - .05), s.y + y, 0, .1, .12, d - .2, post)
  // Doors with their locking bars.
  const p = f.at(w / 2 - .03, 0, 0), g = new Frame(fabric, p.x, p.z, [f.right.x, f.right.z])
  for (const side of [-1, 1]) {
    const u = side * (d / 4 - .03)
    g.box(skins.steel, u, s.y + s.h / 2, 0, d / 2 - .16, s.h - .3, .03, { tint: coat })
    for (const y of small ? [.5] : [.28, .5, .72])
      g.box(skins.steel, u, s.y + s.h * y, .016, d / 2 - .3, .05, .02, { tint: edge, cast: false })
    for (const q of small ? [0] : [-.2, .2])
      fabric.rod(skins.iron, g.at(u + q, s.y + .14, .04), g.at(u + q, s.y + s.h - .14, .04), .014, { tint: 0x8f8d88, cast: false }, 6)
    g.box(skins.iron, u + side * -.12, s.y + s.h * .42, .055, .2, .03, .025, { tint: 0x8f8d88, cast: false })
  }
}

// A low trailer with double wheels and a bed of planks.
function trailer(kit: Kit, s: Place) {
  const { fabric, skins } = kit, f = s.frame, bed = s.y + s.h
  const count = Math.round(s.w / .24)
  for (let i = 0; i < count; i++)
    f.box(skins.timber, -s.w / 2 + s.w * (i + .5) / count, bed - .03, 0, s.w / count - .012, .06, s.d - .12,
      { tint: i % 3 ? 0xc9b69c : 0xb7a48a })
  for (const o of [-1, 1]) {
    f.box(skins.steel, 0, bed - .13, o * (s.d / 2 - .06), s.w, .22, .1, { tint: 0x6e6257 })
    girder(kit, f.at(-s.w / 2 + .1, bed - .22, o * .5), f.at(s.w / 2 - .1, bed - .22, o * .5), .12, .2, 0x7c7067)
  }
  for (const u of [-1, 1]) f.box(skins.steel, u * (s.w / 2 - .05), bed - .13, 0, .1, .22, s.d - .1, { tint: 0x6e6257 })
  for (const u of [-s.w / 2 + 1, s.w / 2 - 2.05, s.w / 2 - 1.12]) {
    fabric.rod(skins.iron, f.at(u, s.y + .42, -s.d / 2 + .3), f.at(u, s.y + .42, s.d / 2 - .3), .06, { tint: iron }, 8)
    for (const o of [-1, 1]) for (const k of [.24, .5]) {
      const place = turned(f.at(u, s.y + .42, o * (s.d / 2 - k)), f.yaw, Math.PI / 2)
      fabric.lathe(skins.iron, place, [[.22, -.1], [.38, -.11], [.42, -.07], [.42, .07], [.38, .11], [.22, .1]], 20, { tint: 0x2f2e2d })
      fabric.lathe(skins.rust, place, [[0, -.06], [.22, -.07], [.22, .07], [0, .06]], 12, { tint: 0xa39c93 })
    }
  }
  // Two feet carry its front end.
  for (const o of [-.7, .7]) f.box(skins.rust, -s.w / 2 + 2.1, s.y + .32, o, .1, .64, .1, { tint: 0x857b73 })
}

// A tub of riveted plate on four wheels, heaped with salt.
function tub(kit: Kit, s: Place) {
  const { fabric, skins } = kit
  const turn = s.d > s.w
  const f = turn ? new Frame(fabric, s.x, s.z, [s.frame.right.x, s.frame.right.z]) : s.frame
  const [L, W] = turn ? [s.d / 2, s.w / 2] : [s.w / 2, s.d / 2], tint = 0xc4b3a6
  const foot = s.y + .44, rim = s.y + s.h
  const c = (u: number, o: number, y: number, k: number) => f.at(u * (L - .02) * k, y, o * (W - .02) * k)
  const slope = .8
  for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]] as const) {
    fabric.quad(skins.rust, c(ax, az, foot, slope), c(bx, bz, foot, slope), c(ax, az, rim, 1), c(bx, bz, rim, 1), { tint, grain: 14 })
    // The inside, down to the salt.
    fabric.quad(skins.rust, c(bx, bz, rim - .25, .9), c(ax, az, rim - .25, .9), c(bx, bz, rim, .97), c(ax, az, rim, .97),
      { tint, grain: 8, cast: false })
    const [p, q] = [c(ax, az, rim - .02, .985), c(bx, bz, rim - .02, .985)]
    fabric.rod(skins.rust, p, q, .035, { tint: 0x94877d }, 7)
    for (const t of [.25, .5, .75]) {
      const [m, n] = [c(ax, az, foot, slope).lerp(c(bx, bz, foot, slope), t), c(ax, az, rim, 1).lerp(c(bx, bz, rim, 1), t)]
      fabric.rod(skins.rust, m, n, .028, { tint: 0x94877d }, 5)
    }
  }
  mound(kit, f.at(0, rim - .22, 0), L * .9, W * .9, .34, f.yaw, 0xffffff, 10)
  for (const u of [-1, 1]) {
    f.box(skins.rust, u * L * .5, s.y + .36, 0, .12, .16, W * 1.6, { tint: 0x857b73 })
    for (const o of [-1, 1])
      fabric.lathe(skins.rust, turned(f.at(u * L * .5, s.y + .24, o * W * .62), f.yaw, Math.PI / 2),
        [[0, -.05], [.2, -.05], [.24, -.04], [.24, 0], [.2, .01], [.2, .06], [0, .06]], 18, { tint: 0xa1978d })
  }
}

// A low heap of salt, a cone that has slumped.
export function mound({ fabric, skins }: Kit, at: Vector3, rx: number, rz: number, h: number, yaw = 0, tint = 0xffffff, rings = 9,
  cast = true, columns = 25) {
  const { between } = choices(at.x, at.z)
  const waves = [2, 3, 5].map(n => [n, between(0, 6), between(.04, .11)] as const)
  const height = (a: number, r: number) => {
    const edge = 1 + waves.reduce((sum, [n, phase, size]) => sum + size * Math.sin(n * a + phase), 0)
    const q = Math.min(1, r / edge)
    // The very top has slumped to a dome.
    const slope = Math.sqrt(q * q + .0144) - .12 * (1 - q)
    return h * (1 - slope ** 1.2) * (1 + .05 * Math.min(1, 6 * q) * Math.sin(5 * a + r * 9))
  }
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)]
  const place = (a: number, r: number) => {
    const [x, z] = [Math.cos(a) * r * rx * 1.12, -Math.sin(a) * r * rz * 1.12]
    return new Vector3(at.x + x * cos + z * sin, at.y + height(a, r) - .015, at.z - x * sin + z * cos)
  }
  fabric.sheet(skins.crust, columns, rings, (column, row, p, n) => {
    const a = 2 * Math.PI * column / (columns - 1), r = 1 - row / (rings - 1)
    p.copy(place(a, r))
    const across = place(a + .05, Math.max(.02, r)).sub(place(a - .05, Math.max(.02, r))),
      rise = place(a, Math.max(0, r - .05)).sub(place(a, Math.min(1.1, r + .05)))
    n.crossVectors(across, rise).normalize()
    if (r < .03) n.set(0, 1, 0)
    return [p.x / skins.crust.tile, p.z / skins.crust.tile]
  }, { tint, cast })
}

function barrel({ fabric, skins }: Kit, s: Place) {
  const { pick } = choices(s.x, s.z), r = s.w * .49, h = s.h
  const [skin, tint] = pick([[skins.rust, 0xc2b7ab], [skins.steel, 0x7f8c8f], [skins.steel, 0x8e8a80], [skins.rust, 0xa99d92]] as const)
  fabric.lathe(skin, turned(s.frame.at(0, s.y, 0), s.x), [[r * .96, .02], [r, 0], [r, .03], [r * .97, .05], [r * .97, h * .32],
    [r, h * .33], [r, h * .35], [r * .97, h * .36], [r * .97, h * .64], [r, h * .65], [r, h * .67], [r * .97, h * .68],
    [r * .97, h - .05], [r, h - .03], [r, h], [r * .95, h], [r * .95, h], [r * .94, h - .025], [0, h - .025]], 20, { tint })
  fabric.lathe(skins.iron, turned(s.frame.at(r * .6, s.y + h - .025, 0), 0), [[.035, 0], [.035, .018], [0, .018]], 8, { tint: dark })
}

// Staves held by hoops, with brine up to a hand below the rim.
function vat(kit: Kit, s: Place) {
  const { fabric, skins } = kit
  const r = s.w * .49, h = s.h, place = turned(s.frame.at(0, s.y, 0), s.x)
  fabric.lathe(skins.timber, place, [[r * .985, 0], [r, .04], [r, h - .02], [r, h - .02], [r - .015, h], [r - .075, h], [r - .09, h - .02],
    [r - .09, h - .02], [r - .09, h - .16]], 44, { tint: 0xe0d6c9 })
  const hoops = Math.max(3, Math.round(h / .48))
  for (let i = 0; i < hoops; i++) {
    const y = .14 + (h - .34) * i / (hoops - 1)
    fabric.lathe(skins.rust, place, [[r - .004, y], [r + .014, y], [r + .014, y], [r + .014, y + .075], [r + .014, y + .075],
      [r - .004, y + .075]], 44, { tint: 0x8e847b })
  }
  brine(kit, s.frame.at(0, s.y + h - .13, 0), r - .09)
  // Salt has crept over the rim and down the staves.
  fabric.lathe(skins.crust, place, [[r + .006, h - .05], [r - .005, h + .012], [r - .04, h + .022], [r - .085, h + .004],
    [r - .1, h - .13]], 44, { cast: false })
}

export function brine({ fabric, skins }: Kit, at: Vector3, r: number, tint = 0x9fb4ad) {
  fabric.lathe(skins.glaze, turned(at, 0), [[r, 0], [r * .6, 0], [0, 0]], 28, { tint, cast: false })
}

// The old settling tun below the hall. What ran over its rim has set in
// curtains of salt.
function tun(kit: Kit, s: Place) {
  const { fabric, skins } = kit, r = s.w * .49, h = s.h, { between } = choices(s.x, s.z)
  const place = turned(s.frame.at(0, s.y, 0), 0)
  fabric.lathe(skins.timber, place, [[r * .97, .02], [r * .97, h - .06]], 44, { tint: 0xc4b8a9 })
  for (const y of [.28, .95, 1.65, 2.3])
    fabric.lathe(skins.rust, place, [[r * .97, y], [r * .985, y], [r * .985, y], [r * .985, y + .1], [r * .985, y + .1], [r * .97, y + .1]],
      44, { tint: 0x7f756c })
  const waves = [3, 5, 8, 13].map(n => [n, between(0, 6)] as const)
  const drop = (a: number) => .34 + .62 * Math.max(0, .25
    + waves.reduce((sum, [n, phase], i) => sum + Math.sin(n * a + phase) * [.5, .42, .3, .2][i]!, 0))
  const columns = 73, rows = 9
  fabric.sheet(skins.crust, columns, rows, (column, row, p, n) => {
    const a = 2 * Math.PI * column / (columns - 1), t = 1 - row / (rows - 1), long = Math.min(h - .3, drop(a))
    const out = r - .1 + Math.min(1, t * 4.2) * .115 + .05 * Math.sin(Math.PI * Math.min(1, t * 1.05)) * (1 + .5 * Math.sin(13 * a + 4 * t))
    const y = s.y + h + .02 - (t < .24 ? 0 : (t - .24) / .76 * long) + (t < .24 ? .05 * Math.sin(Math.PI * t / .48)
      : .05 * (1 - (t - .24) / .76))
    p.set(s.x + Math.cos(a) * out, y, s.z - Math.sin(a) * out)
    const lean = t < .24 ? 1 - t * 3 : .1
    n.set(Math.cos(a), lean, -Math.sin(a)).normalize()
    return [a * r / skins.crust.tile, y / skins.crust.tile]
  })
  fabric.lathe(skins.crust, turned(s.frame.at(0, s.y + h - .05, 0), 0), [[r - .09, .05], [r * .7, 0], [r * .3, .06], [0, .1]], 30)
}

// Counter of the gatehouse: panels below and a worn top.
function desk({ fabric, skins }: Kit, s: Place) {
  const turn = s.d > s.w
  const f = turn ? new Frame(fabric, s.x, s.z, [s.frame.right.x, s.frame.right.z]) : s.frame, [w, d] = turn ? [s.d, s.w] : [s.w, s.d]
  f.block(skins.timber, 0, s.y + (s.h - .07) / 2, 0, w - .1, s.h - .07, d - .1, { tint: 0xc9b69c, ground: [s.y, s.y] }, 'tb')
  f.block(skins.timber, 0, s.y + s.h - .035, 0, w, .07, d, { tint: oak, grain: 12, turn: true }, 'b')
  for (const side of [-1, 1]) {
    const p = f.at(0, 0, side * (d / 2 - .05)), g = new Frame(fabric, p.x, p.z, [f.out.x * side, f.out.z * side]),
      count = Math.round(w / .9)
    for (let i = 0; i <= count; i++)
      g.box(skins.timber, -w / 2 + .1 + (w - .2) * i / count, s.y + s.h / 2 - .03, .012, .09, s.h - .1, .035, { tint: beam })
    for (const y of [.09, s.h - .13]) g.box(skins.timber, 0, s.y + y, .01, w - .1, .13, .03, { tint: beam })
  }
  // An open ledger, and the lamp to read it by.
  for (const o of [-1, 1])
    f.box(skins.cloth, -.5 + o * .13, s.y + s.h + .012, .25, .25, .022, .34, { tint: 0xefe9d9, cast: false }, 0, o * .03)
  for (let i = 0; i < 3; i++)
    f.box(skins.cloth, .9, s.y + s.h + .025 + i * .045, -.3, .3 - i * .02, .042, .22, { tint: [0x5c4a40, 0x4d5a5c, 0x6d5b48][i]! }, .1 * i)
}

// Steel cabinets in a row, with doors, dials and lamps.
function cabinet({ fabric, skins }: Kit, s: Place) {
  const turn = s.d > s.w
  const f = turn ? new Frame(fabric, s.x, s.z, [s.frame.right.x, s.frame.right.z]) : s.frame, [w, d] = turn ? [s.d, s.w] : [s.w, s.d]
  const coat = 0x9aa0ae, edge = 0x70768a
  for (const side of [1, -1]) {
    const p = f.at(0, 0, side * d / 2), face = new Frame(fabric, p.x, p.z, [f.out.x * side, f.out.z * side])
    const count = Math.max(1, Math.round(w / .85))
    face.sheet(skins.steel, -w / 2, s.y + .08, w / 2, s.y + s.h - .05, -.025, { tint: coat })
    for (let i = 0; i < count; i++) {
      const u = -w / 2 + w * (i + .5) / count, leaf = w / count - .05
      face.box(skins.steel, u, s.y + s.h / 2 + .02, -.012, leaf, s.h - .24, .024, { tint: coat })
      for (let k = 0; k < 5; k++) face.box(skins.iron, u, s.y + .3 + k * .05, .001, leaf * .6, .016, .006, { tint: 0x333a3c, cast: false })
      face.box(skins.iron, u + leaf / 2 - .07, s.y + s.h * .5, .012, .025, .14, .03, { tint: dark, cast: false })
      for (const q of [-.17, .17]) {
        fabric.lathe(skins.glaze, face.place(u + q, s.y + 1.72, 0, Math.PI / 2), [[.1, 0], [.1, .018], [0, .018]], 18,
          { tint: 0xe9e6da, cast: false })
        face.box(skins.iron, u + q + .015, s.y + 1.73, .021, .008, .08, .003, { tint: dark, cast: false }, 0, .5 - q * 3 + i * .4)
      }
      for (const [k, tone] of [0x7c3327, 0xd8b26a, 0x5d8a78].entries())
        fabric.lathe(skins.glaze, face.place(u - .15 + .15 * k, s.y + 1.44, 0, Math.PI / 2), [[.022, 0], [.022, .02], [0, .026]], 8,
          { tint: tone, cast: false })
    }
  }
  for (const side of [1, -1]) {
    const p = f.at(side * w / 2, 0, 0)
    new Frame(fabric, p.x, p.z, [f.right.x * side, f.right.z * side]).sheet(skins.steel, -d / 2 + .02, s.y + .08, d / 2 - .02,
      s.y + s.h - .05, -.006, { tint: coat })
  }
  f.box(skins.steel, 0, s.y + s.h - .03, 0, w, .06, d, { tint: edge })
  f.box(skins.iron, 0, s.y + .04, 0, w - .06, .08, d - .06, { tint: dark })
}

// Shelves with trays of drill cores: salt, clay and rock from every depth.
const stone = [0xefebe2, 0xc9c1b2, 0x8f8779, 0xa5785f, 0xdedacf, 0x6f6c68, 0xb79f86] as const
function rack({ fabric, skins }: Kit, s: Place) {
  const { pick, between, chance } = choices(s.x, s.z)
  const turn = s.d > s.w
  const f = turn ? new Frame(fabric, s.x, s.z, [s.frame.right.x, s.frame.right.z]) : s.frame, [w, d] = turn ? [s.d, s.w] : [s.w, s.d]
  const bays = Math.max(1, Math.round(w / 1.05)), rows = 5
  for (let i = 0; i <= bays; i++) for (const o of [-1, 1])
    f.box(skins.timber, -w / 2 + .04 + (w - .08) * i / bays, s.y + s.h / 2, o * (d / 2 - .035), .07, s.h, .07, { tint: beam })
  for (let k = 0; k < rows; k++) {
    const y = s.y + .16 + (s.h - .3) * k / (rows - 1) * .96
    f.box(skins.timber, 0, y, 0, w - .02, .03, d - .04, { tint: 0xc9b69c })
    for (let i = 0; i < bays; i++) {
      const u = -w / 2 + .04 + (w - .08) * (i + .5) / bays, wide = (w - .08) / bays - .1
      if (chance(.08)) continue
      for (const o of [-1, 1]) f.box(skins.plank, u, y + .055, o * (d / 2 - .06), wide, .08, .016, { tint: wood[1] })
      for (const e of [-1, 1]) f.box(skins.plank, u + e * wide / 2, y + .055, 0, .016, .08, d - .1, { tint: wood[1] })
      // Each length of core breaks into a few pieces.
      for (let j = 0; j < 5; j++) {
        const o = -d / 2 + .1 + (d - .2) * (j + .5) / 5
        for (let from = -wide / 2 + .02; from < wide / 2 - .06;) {
          const to = Math.min(wide / 2 - .02, from + between(.14, .5))
          fabric.rod(skins.crust, f.at(u + from, y + .075, o), f.at(u + to - .012, y + .075, o), .033, { tint: pick(stone), cast: false },
            7)
          from = to
        }
      }
    }
  }
}

// A long basin where the shift washed, with a pipe of taps over it.
function trough(kit: Kit, s: Place) {
  const { fabric, skins } = kit, f = s.frame, rim = s.y + s.h
  f.block(skins.floor, 0, s.y + s.h / 2, 0, s.w, s.h, s.d, { ground: [s.y, s.y], tint: 0xd9d5ca }, 'tb')
  for (const o of [-1, 1]) f.box(skins.floor, 0, rim - .03, o * (s.d / 2 - .07), s.w + .03, .09, .16, { tint: 0xe4e0d5 })
  for (const u of [-1, 1]) f.box(skins.floor, u * (s.w / 2 - .07), rim - .03, 0, .16, .09, s.d - .2, { tint: 0xe4e0d5 })
  f.block(skins.floor, 0, rim - .1, 0, s.w - .2, .04, s.d - .2, { tint: 0xb9b5ab }, 'b')
  pipe(kit, [f.at(-s.w / 2 + .3, rim - .1, 0), f.at(-s.w / 2 + .3, rim + .34, 0), f.at(s.w / 2 - .3, rim + .34, 0),
    f.at(s.w / 2 - .3, rim - .1, 0)], .032, 0xb5b1a6)
  const count = Math.round((s.w - .9) / .55)
  for (let i = 0; i < count; i++) for (const o of [-1, 1]) {
    const u = -s.w / 2 + .55 + (s.w - 1.1) * i / (count - 1)
    fabric.rod(skins.steel, f.at(u, rim + .34, 0), f.at(u, rim + .3, o * .17), .016, { tint: 0xc9a765, cast: false }, 6)
    fabric.rod(skins.steel, f.at(u, rim + .3, o * .17), f.at(u, rim + .2, o * .19), .014, { tint: 0xc9a765, cast: false }, 6)
    wheel(kit, f.at(u, rim + .37, o * .1), up, .035, 0xc9a765, 2)
  }
}

// A footing of concrete whose machine is gone. Its bolts are still there.
function plinth(kit: Kit, s: Place) {
  const { skins } = kit, f = s.frame
  f.block(skins.cast, 0, s.y + s.h / 2, 0, s.w, s.h, s.d, { tint: 0xc4c1b8, ground: [s.y, s.y], eaves: s.y + s.h + .1 }, 'b')
  if (s.h < .3) return
  const places = [-1, -.34, .34, 1].flatMap(u => [-1, 1].map(o => f.at(u * (s.w / 2 - .3), s.y + s.h, o * (s.d / 2 - .3))))
  for (const at of places) {
    kit.fabric.rod(skins.rust, at, at.clone().setY(at.y + .1), .018, { tint: 0x8b7f75 }, 6)
    bolts(kit, [at.clone().setY(at.y + .03)], up, .04, 0x6e645c)
  }
  f.box(skins.rust, 0, s.y + s.h + .012, 0, s.w - .35, .024, s.d - .35, { tint: 0x9a8d82 })
}

// Riveted tanks for brine. A lit glass shows how full each one is.
function tank(kit: Kit, s: Place) {
  const { fabric, skins } = kit, r = s.w * .485, h = s.h, tint = 0xc6c8c2
  const place = turned(s.frame.at(0, s.y, 0), 0)
  fabric.lathe(skins.steel, place, [[r + .04, 0], [r + .04, .09], [r + .04, .09], [r, .11], [r, h - .34], [r - .05, h - .19],
    [r - .28, h - .06], [r * .4, h], [0, h]], 44, { tint })
  for (const y of [.42, 1.12, 1.82]) {
    fabric.lathe(skins.steel, place, [[r - .002, y], [r + .014, y], [r + .014, y], [r + .014, y + .09], [r + .014, y + .09],
      [r - .002, y + .09]], 44, { tint: 0xb1b3ad })
    const n = 32
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * i / n, way = new Vector3(Math.cos(a), 0, Math.sin(a))
      bolts(kit, [s.frame.at(0, s.y + y + .045, 0).addScaledVector(way, r + .012)], way, .014, 0x9b9d97)
    }
  }
  const { between } = choices(s.x, s.z), level = between(.95, 1.6)
  const f = new Frame(fabric, s.x, s.z, [-.3, .954]).shifted(r + .07)
  fabric.rod(skins.glow, f.at(0, s.y + .55, 0), f.at(0, s.y + level, 0), .022, { tint: 0x4d8a7c, cast: false }, 8)
  fabric.rod(skins.glaze, f.at(0, s.y + level, 0), f.at(0, s.y + 1.98, 0), .021, { tint: 0x3c4745, cast: false }, 8)
  for (const y of [.52, 2]) fabric.rod(skins.steel, f.at(0, s.y + y, -.1), f.at(0, s.y + y, .02), .024, { tint: 0xc9a765 }, 7)
  for (const u of [-.045, .045])
    fabric.rod(skins.steel, f.at(u, s.y + .5, 0), f.at(u, s.y + 2.02, 0), .006, { tint: 0xc9a765, cast: false }, 5)
  kit.shine(f.at(0, s.y + 1.05, .16), .22, .1, [.42, .9, .78])
  // The tap at its foot, and the pipe that joins all three.
  const g = new Frame(fabric, s.x, s.z, [.35, .937]).shifted(r)
  pipe(kit, [g.at(0, s.y + .4, -.05), g.at(0, s.y + .4, .22), g.at(0, s.y + .1, .22)], .05, 0x8a857e)
  wheel(kit, g.at(0, s.y + .56, .12), new Vector3(0, .9, .4).normalize(), .11)
}

// Cap lamps charging on their rack, each with a spark of light.
function lamps(kit: Kit, s: Place) {
  const { fabric, skins } = kit, { pick, chance } = choices(s.x, s.z)
  const turn = s.d > s.w
  const f = turn ? new Frame(fabric, s.x, s.z, [s.frame.right.x, s.frame.right.z]) : s.frame, [w, d] = turn ? [s.d, s.w] : [s.w, s.d]
  f.block(skins.steel, 0, s.y + s.h / 2, 0, w - .06, s.h - .04, d * .3, { tint: 0x8b9292 }, 'b')
  for (const u of [-1, 1])
    for (const o of [-1, 1]) f.box(skins.steel, u * (w / 2 - .025), s.y + s.h / 2, o * (d / 2 - .025), .05, s.h, .05, { tint: 0x6c7474 })
  for (const side of [-1, 1]) {
    const p = f.at(0, 0, side * d * .15), g = new Frame(fabric, p.x, p.z, [f.out.x * side, f.out.z * side])
    for (let k = 0; k < 4; k++) {
      const y = s.y + .3 + k * .42
      g.box(skins.steel, 0, y, d * .16, w - .06, .025, d * .32, { tint: 0x9ba3a2 })
      const count = Math.round((w - .2) / .17)
      for (let i = 0; i < count; i++) {
        const u = -w / 2 + .14 + (w - .28) * i / (count - 1)
        if (chance(.14)) continue
        g.box(skins.steel, u, y + .09, d * .14, .1, .15, .07, { tint: 0x3a3c3b, cast: false })
        fabric.lathe(skins.glaze, g.place(u, y + .22, d * .2, Math.PI / 2 - .5),
          [[.02, -.05], [.045, -.03], [.045, 0], [.034, .004], [0, .004]], 10, { tint: 0xd6cfbd, cast: false })
        const p2 = g.at(u + .03, y + .13, d * .14 + .038)
        fabric.box(skins.glow, p2.x, p2.y, p2.z, .014, .014, .014, { tint: pick([0x5fae8d, 0x5fae8d, 0xd99a4a]), cast: false })
      }
    }
  }
}

// The winch that hauled the tubs: a drum of rope in a frame, gears and a motor.
function winch(kit: Kit, s: Place) {
  const { fabric, skins } = kit, f = s.frame, axle = s.y + 1.04
  f.block(skins.cast, 0, s.y + .15, 0, s.w, .3, s.d, { tint: 0xc4c1b8, ground: [s.y, s.y] }, 'b')
  const along = turned(f.at(0, axle, 0), f.yaw, 0, -Math.PI / 2)
  const rope: [number, number][] = []
  for (let i = 0; i < 22; i++) rope.push([.38, -1.02 + i * .062], [.405, -.99 + i * .062])
  fabric.lathe(skins.rust, along, [[0, -1.1], [.56, -1.1], [.56, -1.1], [.56, -1.04], [.56, -1.04], [.38, -1.04], ...rope, [.38, .36],
    [.56, .36], [.56, .36], [.56, .42], [.56, .42], [0, .42]], 30, { tint: 0xb3a89e })
  fabric.lathe(skins.rust, along, [[0, .5], [.52, .5], [.52, .5], [.52, .59], [.52, .59], [0, .59]], 36, { tint: 0x857a71 })
  for (const u of [-1.18, .5]) for (const o of [-1, 1])
    girder(kit, f.at(u, s.y + .3, o * .56), f.at(u, axle + .1, o * .06), .1, .14, 0x9a8f85)
  fabric.rod(skins.steel, f.at(-1.28, axle, 0), f.at(.66, axle, 0), .06, { tint: 0xa7a49c }, 9)
  // The motor in its ribbed housing, and the brake.
  fabric.lathe(skins.steel, turned(f.at(1.1, s.y + .68, 0), f.yaw, 0, -Math.PI / 2),
    [[0, -.42], [.26, -.42], [.33, -.36], ...Array.from({ length: 9 }, (_, i) =>
    [[.35, -.3 + i * .07], [.35, -.27 + i * .07], [.32, -.265 + i * .07], [.32, -.235 + i * .07]] as [number, number][]).flat(),
      [.33, .36], [.26, .42], [0, .42]], 24, { tint: 0x8d9a97 })
  f.box(skins.steel, 1.1, s.y + .36, 0, .8, .14, .6, { tint: 0x7a8684 })
  fabric.rod(skins.steel, f.at(-1.32, s.y + .3, .4), f.at(-1.4, s.y + 1.5, .56), .02, { tint: ochre }, 7)
}

// A pump and its motor on one bed.
function engine(kit: Kit, s: Place) {
  const { fabric, skins } = kit, f = s.frame, axle = s.y + .66
  f.block(skins.cast, 0, s.y + .11, 0, s.w, .22, s.d, { tint: 0xc4c1b8, ground: [s.y, s.y] }, 'b')
  const along = turned(f.at(0, axle, 0), f.yaw, 0, -Math.PI / 2)
  // The volute lies across the shaft, with its outlet on top.
  fabric.lathe(skins.steel, along, [[0, -1.18], [.2, -1.18], [.2, -1.18], [.2, -.96], [.36, -.94], [.41, -.84], [.41, -.62], [.36, -.52],
    [.2, -.5], [.12, -.42], [.12, -.12]], 28, { tint: 0x7f9492 })
  fabric.lathe(skins.steel, turned(f.at(-.72, axle, 0), 0), [[.17, 0], [.17, .5], [.17, .5], [.25, .5], [.25, .5], [.25, .57], [.25, .57],
    [0, .57]], 18, { tint: 0x7f9492 })
  fabric.lathe(skins.steel, along, [[.05, -.12], [.13, -.12], [.13, -.12], [.13, .02], [.13, .02], [.05, .02], [.05, .18], [.26, .2],
    [.34, .27], ...Array.from({ length: 11 }, (_, i) =>
    [[.36, .32 + i * .07], [.36, .35 + i * .07], [.33, .355 + i * .07], [.33, .385 + i * .07]] as [number, number][]).flat(),
      [.34, 1.12], [.24, 1.2], [0, 1.22]], 26, { tint: 0xb7a98d })
  for (const u of [-.72, .72]) f.box(skins.rust, u, s.y + .3, 0, .5, .18, .5, { tint: 0x857b73 })
  f.box(skins.steel, .66, axle + .4, 0, .26, .14, .22, { tint: 0xa3977d })
  // Up the wall and away.
  pipe(kit, [f.at(-.72, axle + .55, 0), f.at(-.72, s.y + 2.45, 0), f.at(-.72, s.y + 2.45, -s.d / 2 - .02)], .13, 0xb5b6b0)
  pipe(kit, [f.at(-1.16, axle, 0), f.at(-1.42, axle, 0), f.at(-1.42, s.y + .02, 0)], .13, 0xb5b6b0)
  wheel(kit, f.at(-.72, s.y + 1.75, .2), f.out, .17)
  fabric.rod(skins.steel, f.at(-.72, s.y + 1.75, .05), f.at(-.72, s.y + 1.75, .2), .03, { tint: 0x8a857e }, 7)
  fabric.lathe(skins.glaze, f.place(-.4, s.y + 1.5, .02, Math.PI / 2), [[.09, 0], [.09, .03], [0, .03]], 16,
    { tint: 0xe9e6da, cast: false })
  fabric.rod(skins.steel, f.at(-.72, s.y + 1.42, 0), f.at(-.4, s.y + 1.42, .01), .014, { tint: 0xc9a765, cast: false }, 6)
}

function bench({ skins }: Kit, s: Place) {
  const f = s.frame, alongX = s.w > s.d, long = Math.max(s.w, s.d), deep = Math.min(s.w, s.d)
  for (const o of [-1, 0, 1]) {
    const [u, v] = alongX ? [0, o * deep / 3] : [o * deep / 3, 0]
    f.box(skins.timber, u, s.y + s.h - .025, v, alongX ? long : deep / 3 - .015, .05, alongX ? deep / 3 - .015 : long, { tint: 0xe0cdb2 })
  }
  const count = Math.max(2, Math.round(long / 1.6))
  for (let i = 0; i < count; i++) {
    const a = -long / 2 + .1 + (long - .2) * i / (count - 1)
    f.box(skins.timber, alongX ? a : 0, s.y + (s.h - .05) / 2, alongX ? 0 : a, alongX ? .08 : deep - .06, s.h - .05,
      alongX ? deep - .06 : .08, { tint: beam })
  }
}

const makers: Record<PropKind, (kit: Kit, s: Place, i: number) => void> = {
  crate: cases, sacks, container, trailer, tub, drum: barrel, vat, tun, desk, cabinet, rack, trough, plinth, tank, lamps, winch, engine,
  bench,
  truck: (kit, s) => kit.put('Barrow', s.x, s.y, s.z, Math.PI / 2, 1, { tint: 0xd9cfc4 }),
}

export function goods(kit: Kit) {
  let boxes = 0
  for (const { kind, solid } of props) {
    const s = spotOf(solid)
    makers[kind](kit, { ...s, frame: new Frame(kit.fabric, s.x, s.z, [Math.sin(s.yaw), Math.cos(s.yaw)]) },
      kind === 'container' && s.h > 2 ? boxes++ : 0)
  }
}
