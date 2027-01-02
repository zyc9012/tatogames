import { Matrix4, Quaternion, Vector3 } from 'three'
import { Frame, type Paint } from '../fabric.ts'
import type { Solid } from '../geometry.ts'
import type { Kit as Shared } from '../kit.ts'
import type { Edge } from '../outlines.ts'
import { beam, dark, iron, ochre, type Finish } from './finishes.ts'

export type Kit = Shared<Finish | 'view'>
const up = new Vector3(0, 1, 0)

export const turned = (at: Vector3, yaw: number, pitch = 0, roll = 0) => new Matrix4().compose(at,
  new Quaternion().setFromAxisAngle(up, yaw).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), pitch))
    .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), roll)), new Vector3(1, 1, 1))

// A placement whose Y axis points from one place to another.
export function towards(from: Vector3, to: Vector3) {
  return new Matrix4().compose(from, new Quaternion().setFromUnitVectors(up, to.clone().sub(from).normalize()), new Vector3(1, 1, 1))
}

// The four sides of a solid from left to right, seen from outside.
export function sides({ x0, z0, x1, z1 }: Pick<Solid, 'x0' | 'z0' | 'x1' | 'z1'>): readonly Edge[] {
  return [
    { a: [x0, z1], b: [x1, z1], normal: [0, 1] }, { a: [x1, z1], b: [x1, z0], normal: [1, 0] },
    { a: [x1, z0], b: [x0, z0], normal: [0, -1] }, { a: [x0, z0], b: [x0, z1], normal: [-1, 0] },
  ]
}
export const lengthOf = ({ a, b }: Pick<Edge, 'a' | 'b'>) => Math.hypot(b[0] - a[0], b[1] - a[1])

// A squared timber between two places. Its width lies level.
export function timber({ fabric, skins }: Kit, from: Vector3, to: Vector3, width: number, depth: number, paint: Paint = {}) {
  const way = to.clone().sub(from), length = way.length()
  way.normalize()
  const side = Math.abs(way.y) > .999 ? new Vector3(1, 0, 0) : new Vector3().crossVectors(up, way).normalize()
  const top = new Vector3().crossVectors(way, side)
  const place = new Matrix4().makeBasis(side, top, way).setPosition(from.clone().lerp(to, .5))
  fabric.bar(skins.timber, place, [width, depth, length], { tint: beam, ...paint })
}

// Steel with a flange above and below its web.
export function girder({ fabric, skins }: Kit, from: Vector3, to: Vector3, width: number, depth: number, tint = 0x8d8a85) {
  const way = to.clone().sub(from), length = way.length()
  way.normalize()
  const side = new Vector3().crossVectors(up, way).normalize(), top = new Vector3().crossVectors(way, side)
  const at = (rise: number) => new Matrix4().makeBasis(side, top, way).setPosition(from.clone().lerp(to, .5).addScaledVector(top, rise))
  for (const s of [-1, 1]) fabric.bar(skins.rust, at(s * (depth / 2 - .012)), [width, .024, length], { tint })
  fabric.bar(skins.rust, at(0), [.02, depth - .05, length], { tint })
}

// A round pipe through a list of places, with bends that need no fittings.
export function pipe({ fabric, skins }: Kit, points: readonly Vector3[], r: number, tint = 0xffffff, finish: Finish | 'iron' = 'steel',
  sides = 12) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!]
    const way = b.clone().sub(a).normalize()
    // Overlap at the bends, so that no gap opens on their outer side.
    fabric.rod(skins[finish], i > 1 ? a.clone().addScaledVector(way, -r * .4) : a,
      i + 1 < points.length ? b.clone().addScaledVector(way, r * .4) : b, r, { tint }, sides)
  }
}

export function flange({ fabric, skins }: Kit, at: Vector3, way: Vector3, r: number, tint = iron) {
  const rim = r * 1.42
  fabric.lathe(skins.rust, towards(at, at.clone().add(way)),
    [[r, -.022], [rim, -.022], [rim, -.022], [rim, .022], [rim, .022], [r, .022]], 14, { tint })
}

// A hand wheel with its hub, seen along a direction.
export function wheel({ fabric, skins }: Kit, at: Vector3, way: Vector3, r: number, tint = ochre, spokes = 3) {
  const place = towards(at, at.clone().add(way)), n = 14
  const on = (angle: number, radius: number) => new Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius).applyMatrix4(place)
  for (let i = 0; i < n; i++)
    fabric.rod(skins.steel, on(2 * Math.PI * i / n, r), on(2 * Math.PI * (i + 1.1) / n, r), r * .075, { tint, cast: false }, 6)
  for (let i = 0; i < spokes; i++)
    fabric.rod(skins.steel, on(Math.PI * i / spokes, r), on(Math.PI * i / spokes + Math.PI, r), r * .055, { tint, cast: false }, 5)
  fabric.rod(skins.steel, at.clone().addScaledVector(way, -r * .5), at.clone().addScaledVector(way, r * .1), r * .13,
    { tint, cast: false }, 7)
}

// Posts and two rails of tube, as a guard that hides nobody.
export function railing({ fabric, skins }: Kit, points: readonly Vector3[], height: number, step = 1.7, tint = ochre) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!]
    const count = Math.max(1, Math.round(a.distanceTo(b) / step))
    for (const h of [height, height * .52])
      fabric.rod(skins.steel, a.clone().setY(a.y + h), b.clone().setY(b.y + h), h === height ? .024 : .017, { tint }, 7)
    for (let k = 0; k <= count; k++) {
      const p = a.clone().lerp(b, k / count)
      fabric.rod(skins.steel, p, p.clone().setY(p.y + height), .021, { tint }, 6)
    }
  }
}

export interface Window {
  // Panes across and up.
  cols?: number
  rows?: number
  // What lies behind the glass: a lit room, the sky before sunrise or nothing.
  behind?: 'lamps' | 'dusk' | 'dark'
  // Without timber around it where a wall has none to spare.
  plain?: boolean
  tint?: number
}

const behindGlass = { lamps: ['glow', 0x9b7c58], dusk: ['view', 0xffffff], dark: ['glass', 0x11151c] } as const

// A window of small panes in thin steel bars, with a sill and a head of
// timber. (u, y) is the lower middle.
export function window({ skins }: Kit, f: Frame, u: number, y: number, w: number, h: number,
  { cols = 4, rows = 2, behind = 'dusk', plain = false, tint = beam }: Window = {}) {
  const middle = y + h / 2
  const [glass, shade] = behindGlass[behind]
  f.pane(skins[glass], u, middle, .006, w, h, { tint: shade })
  // Upright bars stand a little in front, so that no two lie in one plane.
  for (let i = 0; i <= cols; i++) {
    const edge = i === 0 || i === cols
    f.bar(skins.steel, u - w / 2 + w * i / cols + (i === 0 ? .022 : i === cols ? -.022 : 0), middle, .008, edge ? .045 : .024, h,
      edge ? .04 : .026, iron)
  }
  for (let i = 0; i <= rows; i++) {
    const edge = i === 0 || i === rows
    f.bar(skins.steel, u, y + h * i / rows + (i === 0 ? .022 : i === rows ? -.022 : 0), .008, w, edge ? .045 : .024, edge ? .036 : .022,
      iron)
  }
  if (plain) return
  f.box(skins.timber, u, y - .05, .055, w + .28, .1, .15, { tint, step: .5 })
  f.box(skins.timber, u, y + h + .055, .04, w + .24, .11, .1, { tint, step: .5 })
  for (const side of [-1, 1]) f.box(skins.timber, u + side * (w / 2 + .05), middle, .03, .1, h, .08, { tint, step: .5 })
}

// Bolts in a row, too small to matter to the light.
export function bolts({ fabric, skins }: Kit, places: readonly Vector3[], way: Vector3, r = .016, tint = dark) {
  for (const at of places)
    fabric.lathe(skins.iron, towards(at, at.clone().add(way)), [[r, 0], [r, r * .8], [0, r]], 6, { tint, cast: false })
}
