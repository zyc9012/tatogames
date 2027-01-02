import { Vector3 } from 'three'
import { Frame, type Paint } from '../../fabric.ts'
import { archway, band, beam, filling, surround, turned, window, type Kit } from '../details.ts'
import { cream, green, type Finish } from '../finishes.ts'
import { m } from '../plan.ts'

const [x0, z0, x1, z1] = [m(378), m(503), m(422), m(547)]
const wide = x1 - x0
const top = 23.4
const stage = 16.2

// A dial from the sheet of pictures, with hands that show a quarter to ten.
export function clock({ skins }: Kit, f: Frame, u: number, y: number, size: number, out: number) {
  const r = size / 2
  f.sheet(skins.prints, u - r, y - r, u + r, y + r, out, { picture: [.002, .002, .498, .498], grain: 24 / size, cast: false })
  for (const [turn, long, w] of [[5.09, .46, .055], [4.5, .68, .035]] as const) {
    const [s, c] = [Math.sin(turn), Math.cos(turn)], middle = long * .42 * r
    f.box(skins.steel, u + s * middle, y + c * middle, out + .03 * r + (w < .05 ? .012 : 0), w * size, long * 1.16 * r, .014 * size,
      { tint: 0x1f2224, cast: false }, 0, -turn)
  }
  f.fabric.lathe(skins.steel, f.place(u, y, out, Math.PI / 2), [[.05 * size, 0], [.05 * size, .06 * r], [0, .07 * r]], 12,
    { tint: 0x8d6a34, cast: false })
}

export function tower(kit: Kit) {
  const { fabric, skins } = kit
  const sides = [[x1, z0, 0, -1], [x0, z0, -1, 0], [x0, z1, 0, 1], [x1, z1, 1, 0]] as const
  for (const [i, [x, z, nx, nz]] of sides.entries()) {
    const f = new Frame(fabric, x, z, [nx, nz]), front = i === 0, foot = front ? 1.8 : 11
    // Stones bond the corners, long and short by turns.
    for (let k = Math.ceil((foot - 1.8) / .46); 1.8 + .46 * (k + 1) < top - .7; k++) for (const end of [0, 1]) {
      const long = (k + end + i) % 2 ? .62 : .4
      f.box(skins.stone, end ? wide - long / 2 : long / 2, 1.8 + .46 * k + .22, .012, long, .44, .05, { step: 1, cast: false })
    }
    if (front) {
      // The door at its foot is never opened.
      const arch = archway(2.5, 2.2, 1.25, 14)
      filling(f, skins.painted, wide / 2, 1.8, 2.5, 2.2, 1.25, .01, { tint: green, turn: true }, skins.painted.tile)
      surround(f, skins.stone, wide / 2, 1.8, arch, .34, .09)
      for (const u of [-.58, .58]) for (const y of [2.3, 3.7])
        f.box(skins.steel, wide / 2 + u, y, .03, .95, .07, .03, { tint: 0x2c302f, cast: false })
      f.bar(skins.steel, wide / 2, 1.8 + 1.72, .012, .05, 3.44, .03, 0x2c302f)
      for (const [u0, u1] of [[0, wide / 2 - 1.58], [wide / 2 + 1.58, wide]] as const) {
        band(f, skins.stone, u0, u1, 1.8, .24, .045, { tint: 0xe9e5dc }, 0)
        band(f, skins.stone, u0, u1, 3.75, .14, .08, {}, 0)
      }
      band(f, skins.stone, 0, wide, 5.95, .2, .1)
      for (const u of [-1.3, 0, 1.3]) window(kit, f, wide / 2 + u, 6.9, .78, 2, { cols: 2, rows: 3, rise: .36, tint: cream })
    }
    for (const u of [-1.3, 0, 1.3]) window(kit, f, wide / 2 + u, 12.1, .78, 2, { cols: 2, rows: 3, rise: .36, tint: cream })
    band(f, skins.stone, 0, wide, stage - .34, .3, .16)
    // The stage with the dials, and louvres for the bell above them.
    const r = 1.8, y = stage + 2.15
    clock(kit, f, wide / 2, y, 2 * r, .014)
    for (const s of [-1, 1]) {
      f.box(skins.stone, wide / 2, y + s * (r + .1), .05, 2 * r + .36, .2, .11, { step: 2 })
      f.box(skins.stone, wide / 2 + s * (r + .1), y, .05, .2, 2 * r, .11, { step: 2 })
    }
    band(f, skins.stone, 0, wide, stage + 4.35, .22, .16)
    for (const u of [wide / 2 - 1.55, wide / 2, wide / 2 + 1.55]) {
      f.sheet(skins.steel, u - .5, stage + 4.95, u + .5, stage + 6.1, .01, { tint: 0x1d2021, grain: 5, cast: false })
      for (let k = 0; k < 6; k++)
        f.box(skins.painted, u, stage + 5.05 + k * .19, .05, 1, .15, .02, { tint: 0x8b9a90, cast: false, step: 2 }, .6)
      for (const side of [-1, 1]) f.box(skins.stone, u + side * .55, stage + 5.52, .03, .1, 1.3, .08, { step: 2 })
      f.box(skins.stone, u, stage + 6.16, .04, 1.3, .12, .11, { step: 2 })
    }
  }

  // A steep slated roof, a small lantern and its cap of green copper.
  const [cx, cz, out] = [(x0 + x1) / 2, (z0 + z1) / 2, wide / 2 + .42]
  const at = (sx: number, sz: number, r: number, y: number) => new Vector3(cx + sx * r, y, cz + sz * r)
  const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const
  const [low, high] = [top + .02, top + 4.9], neck = .95
  for (const [i, [ax, az]] of corners.entries()) {
    const [bx, bz] = corners[(i + 1) % 4]!
    const side = (finish: Finish, r0: number, y0: number, r1: number, y1: number, paint: Paint) =>
      fabric.quad(skins[finish], at(ax, az, r0, y0), at(bx, bz, r0, y0), at(ax, az, r1, y1), at(bx, bz, r1, y1), paint)
    side('slate', out, low, neck, high, { grain: 4, eaves: high, ground: [0, 0] })
    side('painted', .72, high - .1, .72, high + 1.25, { tint: cream, grain: 6 })
    side('steel', 1, high + 1.2, 0, high + 3.1, { tint: 0x7fa295, grain: 6 })
    beam(kit, 'steel', at(ax, az, out, low + .03), at(ax, az, neck, high + .03), .16, .07, { tint: 0x8f979c })
  }
  const under = low - .01
  fabric.quad(skins.plank, at(-1, -1, out, under), at(1, -1, out, under), at(-1, 1, out, under), at(1, 1, out, under), { grain: 3 })
  fabric.lathe(skins.steel, turned(new Vector3(cx, high + 3, cz), 0),
    [[.05, 0], [.05, .5], [.16, .7], [.16, .84], [.04, 1.02], [.02, 1.8], [0, 1.82]], 10, { tint: 0xa98545 })
}
