import { Vector3 } from 'three'
import type { Frame } from '../../fabric.ts'
import { turned, type Kit } from '../details.ts'
import { dark } from '../finishes.ts'
import { Front } from '../fronts.ts'
import { generators } from '../layout.ts'
import { hall, mx, mz, passage } from '../plan.ts'
import { hang } from './pictures.ts'
import { jacket } from './soft.ts'
import { rooms } from './table.ts'

const at = (x: number, y: number, z: number) => new Vector3(mx(x), y, mz(z))
const oak = 0xc4ae8c

// A miner's helmet with a ridge from front to back, by the middle of its rim.
function helmet({ fabric, skins }: Kit, f: Frame, u: number, y: number, out: number, tint: number) {
  const place = turned(f.at(u, y, out), f.yaw), columns = 15, rows = 7, [a, b, c] = [.118, .135, .15]
  fabric.sheet(skins.glaze, columns, rows, (column, row, p, n) => {
    const turn = 2 * Math.PI * column / (columns - 1), rise = Math.PI / 2 * row / (rows - 1), side = Math.sin(turn) * Math.cos(rise)
    // The ridge stands up along the middle.
    const ridge = 1 + .07 * Math.exp(-((side / .16) ** 2)) * Math.sin(rise)
    p.set(a * side * ridge, b * Math.sin(rise) * ridge, c * Math.cos(turn) * Math.cos(rise) * ridge).applyMatrix4(place)
    n.set(side / a, Math.sin(rise) / b, Math.cos(turn) * Math.cos(rise) / c).normalize().transformDirection(place)
    return [column / 14, row / 6]
  }, { tint })
  // The brim reaches further out in front.
  for (const face of [1, -1]) fabric.sheet(skins.glaze, columns, 2, (column, row, p, n) => {
    const turn = 2 * Math.PI * (face > 0 ? column : columns - 1 - column) / (columns - 1), [s, k] = [Math.sin(turn), Math.cos(turn)]
    const wide = row ? 0 : .016 + .036 * Math.max(0, k) ** 2
    p.set((a + wide) * s, (row ? .004 : -.004) + face * .002, (c + wide) * k).applyMatrix4(place)
    n.set(0, face, 0)
    return [column / 14, row]
  }, { tint, cast: false })
}

// Helmets and coats on pegs, where one goes up to the machines.
export function dressing(kit: Kit) {
  const { fabric, skins } = kit, { f } = new Front(kit, [752, 571], [752, 547]), y = passage + 1.62, { frame } = rooms.annex
  f.box(skins.oak, 1.5, y, .02, 2.7, .12, .035, { tint: oak })
  f.box(skins.oak, 1.5, y + .32, .14, 2.7, .03, .28, { tint: oak })
  for (const u of [.2, 1.5, 2.8]) f.box(skins.steel, u, y + .2, .1, .03, .24, .16, { tint: frame, cast: false })
  for (const [i, tint] of [0xc8a964, 0xefede4, 0xc8a964, 0x9a6254, 0x6b8398, 0xc8a964, 0xefede4].entries())
    helmet(kit, f, .33 + .39 * i, y + .342, .15, tint)
  for (const [i, tint] of [0x6f7e8c, 0xa1856c, 0x777b6c, 0xa1856c, 0x6f7e8c].entries()) {
    const u = .45 + .52 * i
    fabric.rod(skins.iron, f.at(u, y, .03), f.at(u, y + .02, .12), .009, { tint: dark, cast: false }, 6)
    jacket(kit, f, u, y + .005, .09, tint, i % 2 ? .96 : .72)
  }
  hang(kit, new Front(kit, [778, 547], [778, 571]).f, 'helmet', 1.5, passage + 1.35, .56, .56, { tint: frame, wide: .025, deep: .025 })
}

// Bands of dark red run along the walls and frame each machine.
export function generating(kit: Kit) {
  const { fabric, skins } = kit
  const band = (x0: number, z0: number, x1: number, z1: number) => {
    const p = (x: number, z: number) => at(x, hall + .004, z)
    fabric.quad(skins.terrazzo, p(x0, z1), p(x1, z1), p(x0, z0), p(x1, z0), { tint: 0xa0695a, cast: false, grain: 9 })
  }
  const wide = 2.4
  for (const [base0, base1] of generators.bases) {
    const [x0, z0, x1, z1] = [base0 - 5, 646, base1 + 5, 670]
    band(x0, z0, x1, z0 + wide)
    band(x0, z1 - wide, x1, z1)
    band(x0, z0 + wide, x0 + wide, z1 - wide)
    band(x1 - wide, z0 + wide, x1, z1 - wide)
  }
  band(624, 697, 788, 697 + wide)
  band(624, 618.4, 735, 618.4 + wide)
  band(624, 618.4 + wide, 624 + wide, 674)

  // Polished rings and caps.
  const brass = { tint: 0xc9a25a }
  for (const [x0, x1] of generators.bases) {
    const place = turned(at((x0 + x1) / 2, hall, generators.z), 0)
    fabric.lathe(skins.iron, place, [[.77, 2.06], [.785, 2.08], [.785, 2.13], [.77, 2.15]], 36, brass)
    fabric.lathe(skins.iron, place, [[.47, 2.94], [.48, 2.96], [.48, 3], [.47, 3.02]], 28, brass)
    fabric.lathe(skins.iron, place, [[.105, 3.535], [.105, 3.62], [.105, 3.62], [0, 3.645]], 18, brass)
  }
}

// Every tool has its place on the board above the bench.
export function mending(kit: Kit) {
  const { fabric, skins } = kit, { f } = new Front(kit, [567, 702], [567, 677]), [y, wide, high, c] = [hall + 1.05, 2.7, 1.25, 1.56]
  f.block(skins.steel, c, y + high / 2, .02, wide, high, .04, { tint: 0x82929c }, 'k')
  for (const s of [-1, 1]) f.box(skins.oak, c + s * wide / 2, y + high / 2, .03, .05, high + .08, .06, { tint: oak })
  for (const s of [0, 1]) f.box(skins.oak, c, y + s * high, .03, wide, .05, .06, { tint: oak })
  const bright = { tint: 0xc9cdcb, cast: false }, wood = { tint: 0xc4a274, cast: false }, handles = [0x9a6254, 0x6b8398, 0x9a6254, 0xbfa672]

  // Spanners by size, open at both ends.
  for (let k = 0; k < 7; k++) {
    const u = c - 1.2 + k * .13, long = .2 + .05 * k, top = y + high - .12, size = .018 + .002 * k
    f.box(skins.iron, u, top - long / 2, .055, .02 + .002 * k, long, .01, bright)
    for (const s of [0, 1]) for (const q of [-1, 1])
      f.box(skins.iron, u + q * size, top - s * long + (s ? -.012 : .012), .055, .014, .045, .012, bright, 0, q * (s ? -.35 : .35))
  }
  // Hammers, saws, pliers and screwdrivers.
  for (const [k, u] of [-.18, .02].entries()) {
    f.box(skins.oak, c + u, y + .86 - .05 * k, .06, .028, .42, .028, wood)
    f.box(skins.iron, c + u, y + 1.07 - .05 * k, .06, .13, .045, .045, { tint: 0x6a6f70, cast: false })
  }
  for (const v of [1.03, .74]) {
    const p = (u: number, h: number) => f.at(c + .75 + u, y + v + h, .055)
    fabric.quad(skins.iron, p(-.32, -.02), p(.2, -.06), p(-.32, .02), p(.2, .07), bright)
    f.box(skins.oak, c + 1.02, y + v, .06, .13, .13, .025, wood)
  }
  for (const [k, tint] of handles.entries()) for (const s of [-1, 1])
    f.box(skins.iron, c - .2 + .16 * k + s * .018, y + .42, .055, .014, .2, .012, { tint, cast: false }, 0, s * .12)
  for (let k = 0; k < 6; k++) {
    const u = c - 1.18 + .14 * k
    f.box(skins.oak, u, y + .4, .06, .03, .11, .03, { tint: handles[(k % 2) * 3]!, cast: false })
    fabric.rod(skins.iron, f.at(u, y + .35, .06), f.at(u, y + .14, .06), .006, bright, 5)
  }
  // A coil of rope at the end.
  for (let k = 0; k < 4; k++)
    fabric.lathe(skins.cloth, f.place(c + .95, y + .32, .05 + .028 * k, Math.PI / 2), [[.17, -.014], [.185, 0], [.17, .014], [.155, 0],
      [.17, -.014]],
      20, { tint: 0xcdb58a, cast: false })
}
