import { Vector3 } from 'three'
import type { Fabric, Paint, Skin } from './fabric.ts'

export type Spot2 = readonly [x: number, z: number]

// Walls in a row, from left to right as seen from the front. The end of each
// is the start of the next.
export interface Edge {
  a: Spot2
  b: Spot2
  normal: Spot2
}

const meets = (p: Spot2, q: Spot2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < .03

// Put edges in order. A row that ends where it began is closed.
export function rows<T extends Edge>(edges: readonly T[]) {
  const left = new Set(edges)
  const out: { edges: T[], closed: boolean }[] = []
  while (left.size) {
    // Begin where nothing leads to, if there is such a place.
    const first = [...left].find(e => ![...left].some(o => o !== e && meets(o.b, e.a))) ?? [...left][0]!
    const row = [first]
    left.delete(first)
    for (;;) {
      const next = [...left].find(e => meets(row.at(-1)!.b, e.a))
      if (!next) break
      row.push(next)
      left.delete(next)
    }
    out.push({ edges: row, closed: row.length > 2 && meets(row.at(-1)!.b, row[0]!.a) })
  }
  return out
}

// How far a corner moves for each metre that both of its walls move out.
function mitre([ax, az]: Spot2, [bx, bz]: Spot2): Spot2 {
  const k = 1 / Math.max(.25, 1 + ax * bx + az * bz)
  return [(ax + bx) * k, (az + bz) * k]
}

// Run a profile of distance out from the wall and height along a row of walls,
// with mitred corners. Points of the profile go round so that its faces look
// outwards: from the wall along the underside, up the front and back on top.
export function moulding(fabric: Fabric, skin: Skin, row: readonly Edge[], closed: boolean, profile: readonly Spot2[], paint: Paint = {},
  extend = 0) {
  for (const [i, { a, b, normal }] of row.entries()) {
    const before = row[i - 1] ?? (closed ? row.at(-1) : undefined), after = row[i + 1] ?? (closed ? row[0] : undefined)
    const left = before ? mitre(before.normal, normal) : normal, right = after ? mitre(normal, after.normal) : normal
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), way = [(b[0] - a[0]) / length, (b[1] - a[1]) / length] as const
    const [p, q] = [before ? 0 : -extend, after ? 0 : extend]
    const at = (end: Spot2, m: Spot2, along: number, [out, y]: Spot2) =>
      new Vector3(end[0] + m[0] * out + way[0] * along, y, end[1] + m[1] * out + way[1] * along)
    for (let k = 1; k < profile.length; k++) {
      const [from, to] = [profile[k - 1]!, profile[k]!]
      fabric.quad(skin, at(a, left, p, from), at(b, right, q, from), at(a, left, p, to), at(b, right, q, to), paint)
    }
    // Close the ends that show.
    if (profile.length < 4) continue
    for (const [end, m, along, open] of [[a, left, p, !before], [b, right, q, !after]] as const) {
      if (!open) continue
      const [c0, c1, c2, c3] = profile.slice(0, 4).map(o => at(end, m, along, o)) as [Vector3, Vector3, Vector3, Vector3]
      if (end === a) fabric.quad(skin, c0, c1, c3, c2, paint)
      else fabric.quad(skin, c1, c0, c2, c3, paint)
    }
  }
}
