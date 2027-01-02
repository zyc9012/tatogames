import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import type { Fabric, Frame, Paint, Skin } from '../fabric.ts'
import type { Kit as Shared } from '../kit.ts'
import type { Edge, Spot2 } from '../outlines.ts'
import { dark, iron, type Extras, type Finish } from './finishes.ts'

export type Kit = Shared<Finish | Extras>
const up = new Vector3(0, 1, 0)

export const turned = (at: Vector3, yaw: number, pitch = 0, roll = 0) =>
  new Matrix4().makeRotationFromEuler(new Euler(pitch, yaw, roll, 'YXZ')).setPosition(at)

// A placement whose Y axis points from one place to another.
export function towards(from: Vector3, to: Vector3) {
  return new Matrix4().compose(from, new Quaternion().setFromUnitVectors(up, to.clone().sub(from).normalize()), new Vector3(1, 1, 1))
}

// How far a corner moves for each metre that both of its walls move out.
function mitre([ax, az]: Spot2, [bx, bz]: Spot2): Spot2 {
  const k = 1 / Math.max(.25, 1 + ax * bx + az * bz)
  return [(ax + bx) * k, (az + bz) * k]
}

// Run a profile of distance out from the wall and height along a row of walls,
// with mitred corners. It goes from the wall along the underside, up the front
// and back on top. Courses are finer than the light map, so probes light them.
export function course(fabric: Fabric, skin: Skin, row: readonly Edge[], closed: boolean, profile: readonly Spot2[], paint: Paint = {}) {
  for (const [i, { a, b, normal }] of row.entries()) {
    const before = row[i - 1] ?? (closed ? row.at(-1) : undefined), after = row[i + 1] ?? (closed ? row[0] : undefined)
    const left = before ? mitre(before.normal, normal) : normal, right = after ? mitre(normal, after.normal) : normal
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), columns = Math.max(2, Math.ceil(length / 2.4) + 1)
    const at = (t: number, [out, y]: Spot2, p: Vector3) => p.set(
      a[0] + left[0] * out + (b[0] + right[0] * out - a[0] - left[0] * out) * t, y,
      a[1] + left[1] * out + (b[1] + right[1] * out - a[1] - left[1] * out) * t)
    // Each face keeps its own normals, so that the arrises stay sharp.
    for (let k = 1; k < profile.length; k++) {
      const [from, to] = [profile[k - 1]!, profile[k]!]
      const rise = to[1] - from[1], run = to[0] - from[0], n0 = new Vector3(normal[0] * rise, -run, normal[1] * rise).normalize()
      fabric.sheet(skin, columns, 2, (column, r, p, n) => {
        const t = column / (columns - 1), up = from[1] + from[0] + (r ? Math.hypot(rise, run) : 0)
        at(t, r ? to : from, p)
        n.copy(n0)
        return [(length * t + (paint.shift ?? 0)) / skin.tile, up / skin.tile]
      }, paint)
    }
    // Close the ends that show.
    for (const [open, t, side] of [[!before, 0, -1], [!after, 1, 1]] as const) {
      if (!open || profile.length < 3) continue
      const way = new Vector3(b[0] - a[0], 0, b[1] - a[1]).normalize().multiplyScalar(side)
      const back = profile.map(([, y]) => [profile[0]![0], y] as const)
      fabric.sheet(skin, 2, profile.length, (column, r, p, n) => {
        at(t, (column === 0) === (side < 0) ? back[r]! : profile[r]!, p)
        n.copy(way)
        return [(column ? .1 : 0) / skin.tile, profile[r]![1] / skin.tile]
      }, paint)
    }
  }
}

// One straight course on a frame. Its ends may lie at different heights.
export function band(f: Frame, skin: Skin, u0: number, u1: number, y: number | readonly [number, number], h: number, d: number,
  paint: Paint = {}, extend = d) {
  const [l, r] = typeof y === 'number' ? [y, y] : y, [from, to] = [u0 - extend, u1 + extend]
  const columns = Math.max(2, Math.ceil((to - from) / 2.4) + 1)
  const faces = [[[0, 0], [d, 0]], [[d, 0], [d, h]], [[d, h], [0, h]]] as const
  for (const [k, [a, b]] of faces.entries()) {
    f.fabric.sheet(skin, columns, 2, (column, row, p, n) => {
      const t = column / (columns - 1), [out, v] = row ? b : a, u = from + (to - from) * t
      p.copy(f.at(u, l + (r - l) * t + v, out))
      n.copy(k === 1 ? f.out : up).multiplyScalar(k === 0 ? -1 : 1)
      return [u / skin.tile, (out + v) / skin.tile]
    }, paint)
  }
  for (const [side, u, base] of [[-1, from, l], [1, to, r]] as const) {
    f.fabric.sheet(skin, 2, 2, (column, row, p, n) => {
      p.copy(f.at(u, base + row * h, (column === 0) === (side < 0) ? 0 : d))
      n.copy(f.right).multiplyScalar(side)
      return [column * d / skin.tile, row * h / skin.tile]
    }, paint)
  }
}

// Points of an outline and the direction that leads out of the opening there.
interface Rim { u: number, y: number, nu: number, ny: number }

// From the lower left corner of an opening up, over its arch and down again.
export function archway(w: number, spring: number, rise: number, steps = 10): Rim[] {
  const half = w / 2
  const head = Array.from({ length: steps + 1 }, (_, i): Rim => {
    const angle = Math.PI * (1 - i / steps), [c, s] = [Math.cos(angle), Math.sin(angle)]
    const long = Math.hypot(c * rise, s * half)
    return { u: half * c, y: spring + rise * s, nu: c * rise / long, ny: s * half / long }
  })
  return [{ u: -half, y: 0, nu: -1, ny: 0 }, ...head, { u: half, y: 0, nu: 1, ny: 0 }]
}

// A ring of stone or brick round an opening, standing out from the wall.
export function surround(f: Frame, skin: Skin, u: number, y: number, rim: readonly Rim[], width: number, depth: number, paint: Paint = {}) {
  const along = rim.map((_, i) => rim.slice(1, i + 1).reduce((n, q, k) => n + Math.hypot(q.u - rim[k]!.u, q.y - rim[k]!.y), 0))
  const strip = (from: readonly [side: number, out: number], to: readonly [side: number, out: number], normal: 0 | 1 | -1) =>
    f.fabric.sheet(skin, 2, rim.length, (column, row, p, n) => {
      const q = rim[row]!, [side, out] = column ? to : from
      p.copy(f.at(u + q.u + q.nu * width * side, y + q.y + q.ny * width * side, out))
      if (normal) n.copy(f.right).multiplyScalar(q.nu * normal).addScaledVector(up, q.ny * normal)
      else n.copy(f.out)
      return [(column ? width : 0) / skin.tile, along[row]! / skin.tile]
    }, paint)
  strip([1, depth], [0, depth], 0)
  strip([1, 0], [1, depth], 1)
  strip([0, depth], [0, 0], -1)
}

// Glass or a door leaf that fills an opening with a round head. The texture
// runs from 0 to 1 unless a tile gives its metres. Planks turn to stand up.
export function filling(f: Frame, skin: Skin, u: number, y: number, w: number, spring: number, rise: number, out: number,
  paint: Paint = {}, tile?: number) {
  f.fabric.sheet(skin, 9, 3, (column, row, p, n) => {
    const x = w * (column / 8 - .5), top = spring + rise * Math.sqrt(Math.max(0, 1 - (2 * x / w) ** 2)), v = top * row / 2
    p.copy(f.at(u + x, y + v, out))
    n.copy(f.out)
    return !tile ? [column / 8, v / (spring + rise)] : paint.turn ? [v / tile, x / tile] : [x / tile, v / tile]
  }, { cast: false, ...paint })
}

export interface Window {
  // Panes across and up, and how far its head rises above the springing.
  cols?: number
  rows?: number
  rise?: number
  // The colour of the lamps behind it, or dark glass.
  lit?: number
  tint?: number
  ring?: Finish
  ringTint?: number
  sill?: boolean
}

// A wooden window under a flat arch. Its ring and sill stand out from the
// wall, so that the glass seems to lie deep in it. (u, y) is the lower middle.
export function window({ skins }: Kit, f: Frame, u: number, y: number, w: number, h: number,
  { cols = 2, rows = 2, rise = .3, lit, tint = dark, ring = 'stone', ringTint = 0xffffff, sill = true }: Window = {}) {
  const spring = h - rise
  filling(f, lit === undefined ? skins.glass : skins.glow, u, y, w, spring, rise, .012, { tint: lit ?? 0x1b2226 })
  // The round head keeps the bars short of the stone.
  const top = (x: number) => spring + rise * Math.sqrt(Math.max(0, 1 - (2 * x / w) ** 2))
  for (let i = 0; i <= cols; i++) {
    const edge = i === 0 || i === cols, x = w * (i / cols - .5) + (i === 0 ? .025 : i === cols ? -.025 : 0), high = top(x)
    f.bar(skins.steel, u + x, y + high / 2, .008, edge ? .055 : .038, high, edge ? .05 : .034, tint)
  }
  for (let i = 0; i <= rows; i++) {
    const edge = i === 0 || i === rows
    f.bar(skins.steel, u, y + spring * i / rows + (i === 0 ? .03 : 0), .008, w, edge ? .055 : .034, edge ? .046 : .03, tint)
  }
  surround(f, skins[ring], u, y, archway(w, spring, rise), .17, ring === 'stone' ? .08 : .055, { tint: ringTint })
  if (sill) f.box(skins.stone, u, y - .055, .07, w + .34, .13, .2, { step: 2 })
}

// A rod of painted iron through a list of places, with bends that need no fittings.
export function pipe({ fabric, skins }: Kit, points: readonly Vector3[], r: number, tint = iron, finish: Finish = 'steel', sides = 10) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!], way = b.clone().sub(a).normalize()
    // Overlap at the bends, so that no gap opens on their outer side.
    const from = i > 1 ? a.clone().addScaledVector(way, -r * .4) : a
    const to = i + 1 < points.length ? b.clone().addScaledVector(way, r * .4) : b
    fabric.rod(skins[finish], from, to, r, { tint }, sides)
  }
}

// A curve through a few places, for brackets and scrolls.
export const bend = (count: number, at: (t: number) => Vector3) => Array.from({ length: count + 1 }, (_, i) => at(i / count))

// A quarter circle from a wall up and outwards. Both shares run from 0 to 1.
export const bracket = (count: number, at: (rise: number, out: number) => Vector3) =>
  bend(count, t => at(Math.sin(t * Math.PI / 2), 1 - Math.cos(t * Math.PI / 2)))

// A beam from one place to another, with its height upright.
export function beam({ fabric, skins }: Kit, finish: Finish, a: Vector3, b: Vector3, w: number, h: number, paint: Paint = {}) {
  const d = b.clone().sub(a), flat = Math.hypot(d.x, d.z)
  const place = turned(a.clone().add(b).multiplyScalar(.5), Math.atan2(-d.z, d.x), 0, Math.atan2(d.y, flat))
  fabric.bar(skins[finish], place, [d.length(), h, w], { step: 3, ...paint })
}

// An iron frame round an opening in a ceiling.
export function curb({ fabric, skins }: Kit, x0: number, z0: number, x1: number, z1: number, y: number, h: number, w: number) {
  for (const x of [x0, x1]) fabric.box(skins.plate, x, y, (z0 + z1) / 2, w, h, z1 - z0 + w, { step: 2 })
  for (const z of [z0, z1]) fabric.box(skins.plate, (x0 + x1) / 2, y, z, x1 - x0 - w, h, w, { step: 2 })
}

// Posts and rails of iron, as a guard that hides nobody.
export function railing(kit: Kit, points: readonly Vector3[], height = 1.05, gap = 1.3, tint = 0xdcd8cc) {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1]!, points[i]!], count = Math.max(1, Math.round(a.distanceTo(b) / gap))
    for (const h of [height, height * .62, height * .3])
      kit.fabric.rod(kit.skins.steel, a.clone().setY(a.y + h), b.clone().setY(b.y + h), h === height ? .024 : .014, { tint }, 6)
    for (let k = i > 1 ? 1 : 0; k <= count; k++) {
      const p = a.clone().lerp(b, k / count)
      kit.fabric.rod(kit.skins.steel, p, p.clone().setY(p.y + height), .02, { tint }, 6)
    }
  }
}

// A glass bell that holds a telegraph wire. Returns the place of the wire.
export function insulator({ fabric, skins }: Kit, at: Vector3) {
  fabric.lathe(skins.glaze, turned(at, 0),
    [[.03, 0], [.055, .03], [.055, .03], [.04, .07], [.05, .1], [.05, .1], [.03, .15], [0, .16]], 8, { tint: 0xe9e6dc, cast: false })
  return at.clone().setY(at.y + .15)
}

// A wire sags between its ends. Three sides are enough for so thin a line.
export function wire({ fabric, skins }: Kit, from: Vector3, to: Vector3, sag: number, count = 7) {
  const at = (t: number) => from.clone().lerp(to, t).setY(from.y + (to.y - from.y) * t - 4 * sag * t * (1 - t))
  for (let i = 0; i < count; i++) {
    const [a, b] = [at(i / count), at((i + 1) / count)]
    fabric.lathe(skins.iron, towards(a, b), [[.011, 0], [.011, a.distanceTo(b)]], 3, { tint: 0x1c1f20, cast: false })
  }
}

// A plate girder along a frame, with flanges, stiffeners and its rivets.
export function girder({ skins }: Kit, f: Frame, u0: number, u1: number, y0: number, y1: number, paint: Paint = {}, gap = 1.15) {
  const length = u1 - u0, h = y1 - y0, count = Math.max(1, Math.round(length / gap))
  f.sheet(skins.plate, u0, y0, u1, y1, .012, { grain: 9, ...paint })
  band(f, skins.plate, u0, u1, y0, .05, .13, paint, 0)
  band(f, skins.plate, u0, u1, y1 - .05, .05, .13, paint, 0)
  for (let i = 0; i <= count; i++) {
    const u = u0 + .05 + (length - .1) * i / count
    f.box(skins.plate, u, (y0 + y1) / 2, .055, .07, h - .1, .085, { step: 2, ...paint })
    for (let y = y0 + .14; y < y1 - .1; y += .15) for (const side of [-1, 1]) {
      const v = u + side * .085
      if (v > u0 + .02 && v < u1 - .02) f.pane(skins.plate, v, y, .02, .032, .032, { tint: 0xc8d4cc, cast: false })
    }
  }
}
