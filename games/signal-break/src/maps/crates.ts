import { Frame, type Skin } from './fabric.ts'

// A packing crate of planks held by an outer frame.
export function crate(skin: Skin, f: Frame, x: number, y: number, z: number, w: number, h: number, d: number, tint: number, turn = 0,
  strips = 0xf0e2cc) {
  const { fabric } = f
  const at = f.at(x, 0, z)
  const g = new Frame(fabric, at.x, at.z, [Math.sin(f.yaw + turn), Math.cos(f.yaw + turn)])
  const paint = { tint, grain: 7 }
  g.block(skin, 0, y + h / 2, 0, w - .05, h - .04, d - .05, paint, 'b')
  const rim = .115
  const thick = .036
  // The sides fit between the front and the back, and braces lie below the rim.
  for (const [length, deep, side] of [[w, d, 0], [d - 2 * thick, w, 1]] as const) {
    for (const facing of [1, -1]) {
      const p = side ? g.at(facing * (deep / 2), 0, 0) : g.at(0, 0, facing * (deep / 2))
      const face = new Frame(fabric, p.x, p.z, side ? [g.right.x * facing, g.right.z * facing] : [g.out.x * facing, g.out.z * facing])
      const strip = (u: number, v: number, sw: number, sh: number, roll = 0) =>
        face.box(skin, u, v, -thick / 2 - (roll ? .006 : 0), sw, sh, thick, { tint: strips }, 0, roll)
      for (const v of [y + rim / 2, y + h - rim / 2]) strip(0, v, length, rim)
      const posts = Math.max(1, Math.round(length / 1.25))
      for (let i = 0; i <= posts; i++) strip(-length / 2 + rim / 2 + (length - rim) * i / posts, y + h / 2, rim, h - 2 * rim)
      const bay = (length - rim) / posts - rim
      const rise = h - 2 * rim
      if (h > .7 && !side) for (let i = 0; i < posts; i++) {
        strip(-length / 2 + rim + (length - rim) * i / posts + bay / 2, y + h / 2, Math.hypot(bay, rise) - .07, .09,
          Math.atan2(rise, bay) * (i % 2 ? -1 : 1))
      }
    }
  }
  for (const z1 of [-.34, 0, .34]) g.box(skin, 0, y + h - .008, z1 * d, w - .02, .03, .1, { tint: strips })
}
