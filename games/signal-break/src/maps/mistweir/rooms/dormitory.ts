import { Vector3 } from 'three'
import { spotOf } from '../../bodies.ts'
import { Frame } from '../../fabric.ts'
import { pipe, turned, type Kit } from '../details.ts'
import { Front } from '../fronts.ts'
import { props } from '../layout.ts'
import { bank, dormitory, mx, mz } from '../plan.ts'
import { drape, jacket, rope, towel } from './soft.ts'
import { rooms } from './table.ts'

const brass = 0xc4a060, white = 0xf1f0e8
const at = (x: number, y: number, z: number) => new Vector3(mx(x), y, mz(z))

// A flask with a painted shell, a cork and a handle.
function flask({ fabric, skins }: Kit, p: Vector3, tint: number, yaw: number) {
  const place = turned(p, yaw)
  fabric.lathe(skins.steel, place, [[.058, 0], [.062, .01], [.062, .22], [.058, .235], [.034, .285], [.034, .285], [.03, .3], [0, .3]],
    14, { tint })
  fabric.lathe(skins.iron, place, [[.036, .285], [.036, .32], [.03, .325], [0, .325]], 10, { tint: 0xb9bcba, cast: false })
  const side = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), on = (out: number, y: number) => p.clone().addScaledVector(side,
    out).setY(p.y + y)
  for (const [a, b] of [[on(.058, .2), on(.105, .18)], [on(.105, .18), on(.105, .08)], [on(.105, .08), on(.06, .05)]] as const)
    fabric.rod(skins.iron, a, b, .006, { tint: 0xb9bcba, cast: false }, 5)
}

// An enamel basin with a coloured rim.
function basin({ fabric, skins }: Kit, p: Vector3, rim = 0x5d7f9c, r = .19) {
  const h = r * .42, place = turned(p, 0), inside = [[0, .012], [r * .68, .014], [r * .93, h + .006]] as const
  fabric.lathe(skins.glaze, place, [[r * .6, 0], [r * .7, .008], [r * .94, h], [r * .94, h]], 20, { tint: white, cast: false })
  fabric.lathe(skins.glaze, place, [[r * .94, h - .006], [r * 1.02, h], [r * 1.02, h + .008], [r * .93, h + .008]], 20,
    { tint: rim, cast: false })
  // Its inside looks up: the profile runs down towards the middle.
  fabric.lathe(skins.glaze, place, [...inside].reverse(), 20, { tint: 0xe4e6e2, cast: false })
}

// Beds under nets that are tied back at the corners, and the washing on a
// line in the last room, above the heads of those who stand at its open side.
export function sleeping(kit: Kit) {
  const { fabric, skins } = kit, { steel } = rooms.dormitory
  for (const [i, { solid }] of props.filter(p => p.kind === 'bunk').entries()) {
    const s = spotOf(solid), f = new Frame(fabric, s.x, s.z, [0, 1]), [w, d] = [s.w / 2 - .02, s.d / 2 - .02], top = dormitory + 2.42
    for (const u of [-w, w]) for (const o of [-d, d])
      fabric.rod(skins.steel, f.at(u, dormitory + 1.68, o), f.at(u, top, o), .011, { tint: steel, cast: false }, 6)
    for (const side of [1, -1]) fabric.sheet(skins.cloth, 7, 4, (column, row, p, n) => {
      const [a, b] = [column / 6, side > 0 ? 1 - row / 3 : row / 3]
      p.copy(f.at((a - .5) * 2 * w, top - (side > 0 ? 0 : .004) - .07 * Math.sin(Math.PI * a) * Math.sin(Math.PI * b), (b - .5) * 2 * d))
      n.set(0, side, 0)
      return [a * 4, b * 2]
    }, { tint: white, cast: side < 0 })
    drape(kit, f, -w, w, top, top - .2, d, { folds: 9, deep: .012, tint: white, seed: i })
    for (const u of [-w + .12, w - .12]) for (const o of [-d + .02, d - .02])
      drape(kit, f, u - .12, u + .12, top - .02, dormitory + .95, o, { folds: 3, deep: .035, tied: .38, tint: white, seed: i + u })
  }

  const line = new Front(kit, [134, 42], [164, 42]), y = dormitory + 2.5
  const along = rope(kit, line.f.at(0, y, 0), line.f.at(3.75, y, 0), .05)
  for (const [u, worn, tint] of [[.5, true, 0x6f7e8c], [1.12, false, 0xe9e4d6], [1.72, true, 0x7c8994], [2.32, false, 0xc3a294],
    [2.86, true, 0x80857a], [3.36, false, 0xd8dfe2]] as const) {
    const p = along(u / 3.75)
    if (worn) jacket(kit, line.f, u, p.y + .01, 0, tint)
    else towel(kit, line.f, u, p.y, 0, .42, .5, tint)
  }

  // Flasks and mugs on the long table.
  const table = at(232.5, dormitory + .76, 67)
  for (const [k, tint] of [0x9a5c50, 0x5f7f70, 0x5b7690, 0xb39a68].entries())
    flask(kit, table.clone().add(new Vector3(-.55 + .19 * k, 0, .2)), tint, k * 1.7)
  for (const [x, z] of [[.12, .1], [.34, -.12], [.55, .16]] as const)
    fabric.lathe(skins.glaze, turned(table.clone().add(new Vector3(x, 0, z)), 0),
      [[.036, 0], [.04, .004], [.04, .085], [.037, .087], [.034, .085], [.034, .01], [0, .01]], 12, { tint: white, cast: false })
  // A basin below each bed, and a towel over its rail.
  for (const [x, z, tint] of [[182, 37, 0xc3a294], [193, 36.6, 0xa6b7c1], [205.6, 31.6, 0xcbb98f], [223, 31.8, 0xa6b7c1],
    [240, 31.6, 0xabb8a4]] as const) {
    basin(kit, at(x, dormitory, z))
    towel(kit, new Frame(fabric, mx(x + 3.6), mz(z + 1.8), [0, 1]), 0, dormitory + 1.36, .03, .26, .5, tint)
  }
}

// A tiled trough with a row of brass taps, and mirrors above it.
export function washing(kit: Kit) {
  const { fabric, skins } = kit, { frame } = rooms.washroom
  const { f, length } = new Front(kit, [360, 47], [360, 74]), top = bank + .95
  pipe(kit, [f.at(.06, top + .24, .07), f.at(length - .06, top + .24, .07)], .018, 0xc3c8c8, 'steel', 8)
  const count = 6, paint = { tint: brass, cast: false }
  for (let i = 0; i < count; i++) {
    const u = .35 + (length - .7) * i / (count - 1)
    fabric.rod(skins.iron, f.at(u, top + .24, .07), f.at(u, top + .24, .17), .013, paint, 7)
    fabric.rod(skins.iron, f.at(u, top + .245, .165), f.at(u, top + .15, .185), .012, paint, 7)
    fabric.rod(skins.iron, f.at(u, top + .25, .13), f.at(u, top + .3, .13), .008, paint, 6)
    f.box(skins.iron, u, top + .305, .13, .07, .014, .014, paint)
  }
  // Old mirrors have gone dull, and show no more than the light of the room.
  for (const u of [.75, 1.69, 2.63]) {
    f.sheet(skins.glaze, u - .4, top + .5, u + .4, top + 1.02, .02, { tint: 0x8b999e, cast: false })
    for (const s of [-1, 1]) f.box(skins.steel, u + s * .41, top + .76, .018, .025, .57, .03, { tint: frame, cast: false })
    for (const s of [-1, 1]) f.box(skins.steel, u, top + .76 + s * .27, .018, .84, .025, .03, { tint: frame, cast: false })
  }
  // The hollow of the trough is wet and dark. A few things stand on its rim.
  const bed = (u: number, o: number) => f.at(u, top + .004, o)
  fabric.quad(skins.tile, bed(.1, .86), bed(length - .1, .86), bed(.1, .2), bed(length - .1, .2), { tint: 0x9aabb0, cast: false })
  for (const [u, rim] of [[.62, 0x5d7f9c], [2.2, 0x9a5c50]] as const) basin(kit, f.at(u, top + .008, .55), rim, .2)
  for (const [u, tint] of [[1.2, 0xd6c48e], [1.32, 0xcfaea6], [2.9, 0xa7bbb2]] as const)
    f.box(skins.steel, u, top + .03, .14, .07, .03, .045, { tint, cast: false }, .3)
}
