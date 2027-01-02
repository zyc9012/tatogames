import { Vector3 } from 'three'
import { Frame } from '../fabric.ts'
import type { Kit } from './details.ts'
import { green } from './finishes.ts'
import { leaves } from './layout.ts'

// Ledged doors of painted planks, hung on long iron straps. Every leaf has
// the size of the solid that stops shots.
export function gates(kit: Kit) {
  const { fabric, skins } = kit
  for (const { leaf, bottom, top } of leaves) {
    const { x, z, ux, uz, width, halfDepth: half } = leaf!, h = top - bottom - .03
    for (const side of [1, -1]) {
      // Both faces read from left to right, so the far one starts at the free edge.
      const start = side > 0 ? { x: x - uz * half, z: z + ux * half } : { x: x + ux * width + uz * half, z: z + uz * width - ux * half }
      const f = new Frame(fabric, start.x, start.z, [-uz * side, ux * side]), hinge = side > 0 ? 0 : width, way = side > 0 ? 1 : -1
      f.sheet(skins.painted, 0, bottom, width, bottom + h, -.03, { tint: green, turn: true, shift: x * 3.1 + side, grain: 14 })
      // A frame round its edge and rails across it stand out from the boards,
      // and the straps lie on top of them at the full depth.
      for (const u of [.07, width - .07]) f.box(skins.painted, u, bottom + h / 2, -.022, .14, h, .036, { tint: green, turn: true })
      for (const y of [.09, h - .09]) f.box(skins.painted, width / 2, bottom + y, -.022, width - .28, .18, .037, { tint: green })
      for (const t of [.2, .52, .84]) {
        f.box(skins.painted, width / 2, bottom + h * t - .16, -.022, width - .28, .16, .037, { tint: green })
        f.box(skins.steel, hinge + way * width * .46, bottom + h * t, -.014, width * .9, .075, .028, { tint: 0x2c302f, step: 2 })
        for (const k of [.1, .35, .6, .85])
          f.box(skins.steel, hinge + way * width * k, bottom + h * t, -.001, .03, .03, .012, { tint: 0x454c49, cast: false })
      }
      const u = hinge + way * (width - .2), y = bottom + Math.min(1.1, h * .34)
      f.box(skins.steel, u, y, -.008, .1, .32, .02, { tint: 0x8f6f3b, cast: false })
      fabric.rod(skins.steel, f.at(u, y + .11, .002), f.at(u, y + .11, .05), .012, { tint: 0xa98545, cast: false }, 6)
      fabric.rod(skins.steel, f.at(u, y - .11, .002), f.at(u, y - .11, .05), .012, { tint: 0xa98545, cast: false }, 6)
      fabric.rod(skins.steel, f.at(u, y - .13, .048), f.at(u, y + .13, .048), .013, { tint: 0xa98545, cast: false }, 6)
    }
    const edge = new Frame(fabric, x + ux * width, z + uz * width, [ux, uz]), back = new Frame(fabric, x, z, [-ux, -uz])
    for (const f of [edge, back]) f.sheet(skins.painted, -half, bottom, half, bottom + h, -.012, { tint: green, turn: true, grain: 9 })
    const p = (u: number, v: number) => new Vector3(x + ux * u - uz * v, bottom + h, z + uz * u + ux * v)
    fabric.quad(skins.painted, p(0, half), p(width, half), p(0, -half), p(width, -half), { tint: green, grain: 9 })
  }
}
