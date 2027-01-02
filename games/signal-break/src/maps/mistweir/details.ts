import { Matrix4, Quaternion, Vector3 } from 'three'
import type { Frame, Paint } from '../fabric.ts'
import type { Kit as Shared } from '../kit.ts'
import { dark, frame, sill, steel, type Finish } from './finishes.ts'

export type Kit = Shared<Finish>
const up = new Vector3(0, 1, 0)

export interface Window {
  // Panes across and up.
  cols?: number
  rows?: number
  // Daylight behind frosted glass, for windows seen from inside.
  lit?: boolean
  // Without a surround where a wall has none to spare.
  plain?: boolean
  // The paint of its frame, if it is not the green of the machines.
  tint?: number
}

// A steel window with a cast surround. The surround stands out from the wall,
// so that the glass appears to lie deep in it. (u, y) is the lower middle.
export function window({ skins }: Kit, f: Frame, u: number, y: number, w: number, h: number,
  { cols = 3, rows = 2, lit = false, plain = false, tint: paint }: Window = {}) {
  const [metal, tint] = paint === undefined ? [skins.machine, frame] : [skins.steel, paint]
  const middle = y + h / 2
  f.pane(lit ? skins.glow : skins.glass, u, middle, .006, w, h, { tint: lit ? 0xa9b8bd : 0x1a2224 })
  // Upright bars stand a little in front, so that no two lie in one plane.
  const bar = lit ? .034 : .03
  for (let i = 0; i <= cols; i++) {
    const edge = i === 0 || i === cols
    f.bar(metal, u - w / 2 + w * i / cols + (i === 0 ? .025 : i === cols ? -.025 : 0), middle, .008, edge ? .05 : bar, h,
      edge ? .045 : .03, tint)
  }
  for (let i = 0; i <= rows; i++) {
    const edge = i === 0 || i === rows
    f.bar(metal, u, y + h * i / rows + (i === 0 ? .025 : i === rows ? -.025 : 0), .008, w, edge ? .05 : bar, edge ? .041 : .026,
      tint)
  }
  if (plain) return
  const stone: Paint = { tint: sill, step: .5 }
  f.box(skins.cast, u, y - .05, .07, w + .26, .1, .2, stone)
  f.box(skins.cast, u, y + h + .055, .045, w + .22, .11, .13, stone)
  for (const side of [-1, 1]) f.box(skins.cast, u + side * (w / 2 + .055), middle, .035, .11, h, .1, stone)
}

// A steel door in its frame, with ribs, a lever and a kick plate.
export function door({ skins }: Kit, f: Frame, u: number, y: number, w: number, h: number, leaves = 1, tint = 0xe6ede6) {
  f.sheet(skins.gate, u - w / 2, y, u + w / 2, y + h, .012, { tint, cast: false, grain: 9 })
  for (const side of [-1, 1]) f.box(skins.machine, u + side * (w / 2 + .03), y + h / 2, .03, .08, h + .08, .09, { tint: frame })
  f.box(skins.machine, u, y + h + .04, .03, w + .14, .08, .09, { tint: frame })
  for (let i = 0; i < leaves; i++) {
    const leaf = w / leaves, c = u - w / 2 + leaf * (i + .5), hand = i % 2 ? -1 : 1
    for (const t of [.12, .5, .88]) f.box(skins.machine, c, y + h * t, .02, leaf - .14, .05, .03, { tint: frame, cast: false })
    f.box(skins.rust, c, y + .13, .017, leaf - .08, .2, .012, { tint: 0xb7b3aa, cast: false })
    f.box(skins.iron, c + hand * (leaf / 2 - .12), y + 1.02, .06, .13, .022, .022, { tint: dark, cast: false })
  }
}

// A pipe down a wall, with its clamps and a shoe at the foot.
export function downpipe({ fabric, skins }: Kit, f: Frame, u: number, y0: number, y1: number, r = .05, tint = 0xb4bdb4) {
  const out = r + .05
  fabric.rod(skins.machine, f.at(u, y0 + .12, out), f.at(u, y1, out), r, { tint }, 10)
  fabric.rod(skins.machine, f.at(u, y0 + .14, out), f.at(u, y0 + .03, out + .13), r, { tint }, 10)
  for (let y = y0 + .7; y < y1; y += 1.9) f.box(skins.iron, u, y, r + .03, 2 * r + .05, .035, 2 * r + .06, { tint: steel, cast: false })
}

// A round pipe through a list of places, with bends that need no fittings.
export function pipe({ fabric, skins }: Kit, points: readonly Vector3[], r: number, tint = frame, finish: Finish = 'machine', sides = 12) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!]
    const way = b.clone().sub(a).normalize()
    // Overlap at the bends, so that no gap opens on their outer side.
    const [from, to] = [i > 1 ? a.clone().addScaledVector(way, -r * .4) : a, i + 1 < points.length ? b.clone().addScaledVector(way,
      r * .4) : b]
    fabric.rod(skins[finish], from, to, r, { tint }, sides)
  }
}

export const turned = (at: Vector3, yaw: number, pitch = 0, roll = 0) => new Matrix4().compose(at,
  new Quaternion().setFromAxisAngle(up, yaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch))
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll)), new Vector3(1, 1, 1))

// A placement whose Y axis points from one place to another.
export function towards(from: Vector3, to: Vector3) {
  return new Matrix4().compose(from, new Quaternion().setFromUnitVectors(up, to.clone().sub(from).normalize()), new Vector3(1, 1, 1))
}

// Posts, two rails and a toe board of steel tube, as a guard that hides nobody.
export function railing({ fabric, skins }: Kit, points: readonly Vector3[], height = 1.05, step = 1.5, tint = 0x8fa398) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!]
    const count = Math.max(1, Math.round(a.distanceTo(b) / step))
    for (const h of [height, height * .55])
      fabric.rod(skins.machine, a.clone().setY(a.y + h), b.clone().setY(b.y + h), h === height ? .026 : .018, { tint, cast: true }, 6)
    for (let k = i > 1 ? 1 : 0; k <= count; k++) {
      const p = a.clone().lerp(b, k / count)
      fabric.rod(skins.machine, p, p.clone().setY(p.y + height), .022, { tint }, 6)
    }
  }
}
