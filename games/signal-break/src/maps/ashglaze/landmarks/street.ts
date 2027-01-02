import { Matrix4, Vector3 } from 'three'
import { choices } from '../../choices.ts'
import { Frame, type Fabric } from '../../fabric.ts'
import { darkTimber, timber, type Skins } from '../finishes.ts'
import { lattice } from '../joinery.ts'
import type { Kit } from '../kit.ts'
import { bays, shelfRows, type Opening } from '../looks.ts'
import { mx, mz } from '../plan.ts'

const granite = 0xd9dbd6
const white = 0xe9ede6
const cobalt = 0x4a6ea8

// Radius and height of a few thrown shapes, for a height of one.
const shapes = [
  [[.2, 0], [.22, .03], [.34, .3], [.36, .52], [.27, .74], [.13, .84], [.12, .92], [.17, 1], [.14, 1]],
  [[.18, 0], [.2, .04], [.19, .2], [.31, .46], [.35, .66], [.29, .8], [.16, .88], [.15, .95], [.19, 1], [.15, 1]],
  [[.16, 0], [.18, .03], [.32, .2], [.33, .32], [.2, .5], [.095, .64], [.085, .9], [.13, 1], [.1, 1]],
  [[.3, 0], [.32, .03], [.44, .32], [.45, .52], [.38, .72], [.28, .8], [.28, .84], [.33, .88], [.25, 1], [0, 1.02]],
] as const
const glazes = [0xe9ede6, 0xe9ede6, 0xb4d0bb, 0x8fbba4, 0xa04a3e, 0x54759f, 0xc79a5a, 0x6fa6a2, 0xddd2b4]

function vase(kit: Kit, at: Vector3, height: number, shape: number, tint: number) {
  const { fabric, skins } = kit
  const place = new Matrix4().makeTranslation(at.x, at.y, at.z)
  const profile = shapes[shape]!.map(([r, y]) => [r * height, y * height] as const)
  fabric.lathe(skins.glaze, place, profile, 11, { tint, cast: false })
  if (tint !== white) return
  // Cobalt lines around the plain white ones.
  for (const t of [.42, .5, .8]) {
    const i = profile.findIndex(([, y]) => y >= t * height)
    const [a, b] = [profile[i - 1]!, profile[i]!]
    const r = a[0] + (b[0] - a[0]) * (t * height - a[1]) / (b[1] - a[1]) + .003
    fabric.lathe(skins.glaze, place, [[r, t * height - .012], [r, t * height + .012]], 11, { tint: cobalt, cast: false })
  }
}

// Shelves behind an opening in the wall, full of wares.
function shop(kit: Kit, { a, b, bottom, top, depth }: Opening) {
  const { fabric, skins } = kit
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const right = [(b[0] - a[0]) / length, (b[1] - a[1]) / length] as const
  const f = new Frame(fabric, a[0], a[1], [-right[1], right[0]])
  const paint = { tint: 0xf4eddc, grain: 18, cast: false }
  const at = (u: number, y: number, out: number) => f.at(u, y, out)
  fabric.quad(skins.lime, at(0, bottom, -depth), at(length, bottom, -depth), at(0, top, -depth), at(length, top, -depth), paint)
  fabric.quad(skins.lime, at(0, bottom, 0), at(0, bottom, -depth), at(0, top, 0), at(0, top, -depth), paint)
  fabric.quad(skins.lime, at(length, bottom, -depth), at(length, bottom, 0), at(length, top, -depth), at(length, top, 0), paint)
  const planks = { ...paint, tint: timber }
  fabric.quad(skins.plank, at(0, bottom, 0), at(length, bottom, 0), at(0, bottom, -depth), at(length, bottom, -depth), planks)
  fabric.quad(skins.plank, at(0, top, -depth), at(length, top, -depth), at(0, top, 0), at(length, top, 0), planks)

  const { between, pick, next } = choices(a[0], a[1])
  const rise = (top - bottom) / shelfRows
  for (let k = 0; k < shelfRows; k++) {
    const y = bottom + k * rise
    if (k) f.box(skins.plank, length / 2, y - .02, -depth / 2, length, .04, depth - .04, { tint: timber })
    for (let u = .17; u < length - .12; u += between(.24, .34)) {
      const spot = f.at(u, y + .002, -depth * between(.35, .6))
      if (next() < .28) {
        const name = pick(['Ginger', 'Bottle', 'Jar', 'Ewer'] as const)
        kit.put(name, spot.x, spot.y, spot.z, between(0, 6), between(.92, 1.12), { cast: false })
      } else vase(kit, spot, between(.3, rise - .14), Math.floor(next() * shapes.length), pick(glazes))
    }
  }

  // Timber posts, a sill and a head frame the opening.
  for (const u of [-.062, length / 2, length + .062]) {
    f.box(skins.plank, u, (bottom + top) / 2, .03, .14, top - bottom + .1, .12, { tint: darkTimber, step: .25 })
  }
  f.box(skins.plank, length / 2, bottom - .07, .06, length + .34, .13, .2, { tint: darkTimber })
  f.box(skins.plank, length / 2, top + .08, .05, length + .34, .18, .16, { tint: darkTimber })
  f.block(skins.board, length / 2, bottom - .42, .02, length + .28, .58, .06, { tint: 0xdec7b2, grain: 8 }, 'kbt')
  const lamp = f.at(length / 2, top - .1, -.08)
  kit.shine(lamp, 1.1, .05, [1, .84, .64], f.out.clone().multiplyScalar(-1).setY(-1.1).normalize())
  return { f, length }
}

// Striped cloth on a light frame, with a scalloped edge.
function awning(fabric: Fabric, skins: Skins, f: Frame, u0: number, u1: number, y: number) {
  const reach = 1.05
  const drop = .5
  const count = Math.round((u1 - u0) / .34)
  const width = (u1 - u0) / count
  const surface = (u: number, t: number) => f.at(u, y - drop * t - .05 * Math.sin(Math.PI * t), .05 + reach * t)
  for (let i = 0; i < count; i++) {
    const tint = i % 2 ? 0xe9e2d2 : 0x5f7fa3
    const left = u0 + i * width
    for (const under of [false, true]) {
      fabric.sheet(skins.cloth, 2, 4, (column, row, p, n) => {
        const t = 1 - row / 3
        p.copy(surface(left + width * (under ? 1 - column : column), t))
        n.copy(f.out).multiplyScalar(.45)
        n.y = 1
        n.normalize().multiplyScalar(under ? -1 : 1)
        return [column * width / .55, t * 1.1 / .55]
      }, { tint })
      fabric.sheet(skins.cloth, 5, 2, (column, row, p, n) => {
        const s = (under ? 4 - column : column) / 4
        p.copy(surface(left + width * s, 1))
        if (!row) p.y -= .1 + .1 * Math.sin(Math.PI * s)
        n.copy(f.out).multiplyScalar(under ? -1 : 1)
        return [s * width / .55, row * .2 / .55]
      }, { tint, sway: .08 })
    }
  }
  const poles = Math.max(1, Math.round((u1 - u0) / 2.6))
  fabric.rod(skins.plank, surface(u0, 1), surface(u1, 1), .022, { tint: timber }, 6)
  for (let i = 0; i <= poles; i++) {
    const u = u0 + .02 + (u1 - u0 - .04) * i / poles
    const under = (t: number) => surface(u, t).add(new Vector3(0, -.03, 0))
    fabric.rod(skins.plank, under(0), under(1), .02, { tint: timber }, 6)
    fabric.rod(skins.iron, f.at(u, y - .75, .03), surface(u, .8), .012, { tint: 0x55504a, cast: false }, 5)
  }
}

// A vase as tall as a door, on a bracket at the corner where Mid narrows.
function emblem(kit: Kit) {
  const { fabric, skins } = kit
  const [x, z] = [mx(468), mz(499)]
  const f = new Frame(fabric, x, z, [-Math.SQRT1_2, Math.SQRT1_2])
  for (const [y, reach, wide] of [[3.72, .36, .34], [3.96, .72, .46], [4.2, 1.16, .74]] as const) {
    f.box(skins.stone, 0, y, reach / 2 - .1, wide, .25, reach + .2, { tint: granite })
  }
  const middle = f.at(0, 0, .74)
  fabric.box(skins.stone, middle.x, 4.38, middle.z, 1.02, .12, 1.02, { tint: 0xeceee8 }, f.yaw)
  const place = new Matrix4().makeRotationY(-Math.PI / 4).setPosition(middle.x, 4.44, middle.z)
  // The picture is 2.1 m high and wraps around the body once.
  const body = [[.33, .16], [.4, .3], [.52, .62], [.585, .95], [.6, 1.2], [.57, 1.45], [.48, 1.7], [.36, 1.88], [.24, 1.98]] as const
  fabric.lathe(skins.mural, place, body, 36, { shift: 2.72 })
  fabric.lathe(skins.glaze, place, [[.3, 0], [.36, .02], [.36, .07], [.32, .16]], 32, { tint: cobalt })
  fabric.lathe(skins.mural, place, [[.215, 1.98], [.2, 2.1], [.2, 2.28], [.235, 2.38]], 32, { shift: .02 })
  fabric.lathe(skins.glaze, place, [[.24, 1.97], [.25, 1.99], [.215, 2.02]], 32, { tint: cobalt })
  fabric.lathe(skins.glaze, place, [[.235, 2.38], [.31, 2.46], [.32, 2.5], [.32, 2.5], [.27, 2.5], [.2, 2.4], [0, 2.36]], 32,
    { tint: white })
}

export function street(kit: Kit) {
  const { fabric, skins } = kit
  const north = bays.north.map(o => shop(kit, o))
  const south = bays.south.map(o => shop(kit, o))
  const [first, last] = [north[0]!, north.at(-1)!]
  const span = last.f.at(last.length, 0, 0).sub(first.f.at(0, 0, 0)).length()
  awning(fabric, skins, first.f, -.3, span + .3, 5.3)
  for (const { f, length } of south) awning(fabric, skins, f, -.25, length + .25, 5.3)

  // Rooms above the shops.
  for (const [f, spots] of [[first.f, [1.2, 3.2, 5.2, 7.2, 9.2]], [south[0]!.f, [1.2, 3.2]], [south[1]!.f, [.9]]] as const) {
    spots.forEach((u, i) => lattice(f, skins, u, 6.45, 1.3, 1.15, i % 2 ? 'dark' : 'lit'))
  }
  for (const [f, u] of [[first.f, 2.95], [first.f, 6.4], [south[0]!.f, 3.3]] as const) {
    // A hook over the rail of the awning.
    const p = f.at(u, 4.825, 1.2)
    fabric.rod(skins.iron, f.at(u, 4.825, 1.08), f.at(u, 4.825, 1.21), .008, { tint: 0x3c2f28, cast: false }, 5)
    kit.lantern(p.x, 4.35, p.z, p.y, 2, .19)
  }
  emblem(kit)
}
