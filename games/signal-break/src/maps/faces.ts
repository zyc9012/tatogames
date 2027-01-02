import { footprint, inside, topAt, type Solid } from './geometry.ts'

// Everything that has upright faces to draw. Lintels and ceilings continue
// the walls that they rest on.
export interface Mass<Building extends string = string> {
  solid: Solid
  building: Building | undefined
  // Raised ground, whose sides hold it back.
  ground?: boolean
}

type End = readonly [left: number, right: number]

// One upright face, from left to right as seen from the front, with heights at
// both of its ends. The ground may lie below its lower edge, as under a lintel.
export interface Face<Building extends string = string> {
  mass: Mass<Building>
  a: readonly [x: number, z: number]
  b: readonly [x: number, z: number]
  normal: readonly [x: number, z: number]
  low: End
  high: End
  ground: End
  // The ceiling in front of it, if it stands indoors.
  ceiling: number | undefined
}

export interface Survey<Building extends string> {
  masses: readonly Mass<Building>[]
  // Nothing is drawn below the lowest floor. Ground that begins above this
  // height is a slab with something beneath it.
  lowest: number
  solidGround: number
  // Where ground slopes past this height, a wall that begins there is cut.
  brink?: number
  // The highest ground at a place that lies below a height, and the lowest
  // ceiling above one.
  groundAt(x: number, z: number, below: number): number
  ceilingOver(x: number, z: number, above: number): number | undefined
}

const near = (s: Solid, x: number, z: number, margin: number) => x > s.x0 - margin && x < s.x1 + margin && z > s.z0 - margin &&
  z < s.z1 + margin
const outlines = new Map<Solid, readonly (readonly [number, number])[]>()
export function holds(s: Solid, x: number, z: number) {
  if (!near(s, x, z, 0)) return false
  if (!s.diagonal) return true
  let outline = outlines.get(s)
  if (!outline) outlines.set(s, outline = footprint(s).reverse())
  return inside(outline, { x, y: 0, z })
}

// The building that a loose piece of wall belongs to is the one beside it.
export function belongs<Building extends string>(s: Solid, blocks: readonly { solid: Solid, lot: { building: Building } }[]) {
  const [x, z] = [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2]
  let best: Building | undefined, gap = Infinity
  for (const { solid: o, lot } of blocks) {
    const d = Math.max(o.x0 - s.x1, s.x0 - o.x1, o.z0 - s.z1, s.z0 - o.z1, 0) + .001 * Math.hypot((o.x0 + o.x1) / 2 - x,
      (o.z0 + o.z1) / 2 - z)
    if (d < gap && Math.min(o.top, s.top) > Math.max(o.bottom, s.bottom)) [best, gap] = [lot.building, d]
  }
  return best
}

// Whether one side of a solid lies in a plane and faces the same way.
function flush(s: Solid, [nx, nz]: readonly [number, number], offset: number) {
  const outline = footprint(s)
  return outline.some(([x, z], i) => {
    const [u, w] = outline[(i + 1) % outline.length]!
    return Math.abs(x * nx + z * nz - offset) < .004 && Math.abs(u * nx + w * nz - offset) < .004
  })
}

const eps = .02

function facesOf<B extends string>(mass: Mass<B>, { masses: others, lowest, solidGround, brink, groundAt, ceilingOver }: Survey<B>) {
  const { solid: s } = mass
  const rank = others.indexOf(mass)
  const out: Face<B>[] = []
  // Going round against the clock, seen on the map, keeps the outside on the right.
  const outline = footprint(s)
  const beside = others.filter(o => o.solid !== s && o.solid.x0 <= s.x1 + eps && o.solid.x1 >= s.x0 - eps &&
    o.solid.z0 <= s.z1 + eps && o.solid.z1 >= s.z0 - eps)
  for (const [i, from] of outline.entries()) {
    const to = outline[(i + 1) % outline.length]!
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    if (length < .01) continue
    const [ux, uz] = [(to[0] - from[0]) / length, (to[1] - from[1]) / length]
    const normal = [-uz, ux] as const
    const at = (u: number, out: number) => [from[0] + ux * u + normal[0] * out, from[1] + uz * u + normal[1] * out] as const

    // Cut the side wherever something beside it begins or ends, but never
    // into slivers: one without ground before it would leave a slit.
    const cuts = new Set([0, length])
    for (const { solid: o } of beside) {
      for (const [x, z] of footprint(o)) {
        const u = (x - from[0]) * ux + (z - from[1]) * uz
        if (u > .02 && u < length - .02) cuts.add(Math.round(u * 1000) / 1000)
      }
    }
    if (brink !== undefined) for (const { solid: o, ground } of beside) {
      const [from, to] = [topAt(o, ...at(0, eps)), topAt(o, ...at(length, eps))], u = length * (brink - from) / (to - from)
      if (ground && u > .02 && u < length - .02 && holds(o, ...at(u, eps))) cuts.add(Math.round(u * 1000) / 1000)
    }
    const marks = [...cuts].sort((p, q) => p - q)
    for (let k = 1; k < marks.length; k++) {
      const [u0, u1] = [marks[k - 1]!, marks[k]!]
      if (u1 - u0 < .01) continue
      const [mx, mz] = at((u0 + u1) / 2, eps)
      const ends = [u0 + .004, u1 - .004].map(u => at(u, eps))
      const high = [u0, u1].map(u => topAt(s, ...at(u, 0))) as [number, number]
      const middle = (high[0] + high[1]) / 2

      // What stands in front of it: solid ground first, then boxes.
      let ground: [number, number] = [s.bottom, s.bottom]
      let deepest = -Infinity
      const hidden: [bottom: number, top: End][] = []
      const [ix, iz] = at((u0 + u1) / 2, -eps)
      for (const other of beside) {
        const { solid: o, ground: earth } = other
        if (!holds(o, mx, mz)) {
          // Two solids that overlap and end in one plane share their face.
          if (!earth && !mass.ground && holds(o, ix, iz) && others.indexOf(other) < rank &&
            flush(o, normal, from[0] * normal[0] + from[1] * normal[1]))
            hidden.push([o.bottom, [o.top, o.top]])
          continue
        }
        const top = ends.map(([x, z]) => topAt(o, x, z)) as [number, number]
        if (!earth || o.bottom > solidGround) hidden.push([o.bottom, top])
        else if (top[0] + top[1] > 2 * deepest) {
          deepest = (top[0] + top[1]) / 2
          ground = top
        }
      }

      // Beyond the outer walls there is nobody to look at them.
      if (deepest === -Infinity && !hidden.length) continue
      hidden.sort((p, q) => p[0] - q[0])
      const emit = (low: End, top: End) => {
        if (top[0] + top[1] - low[0] - low[1] < .04) return
        const y = (low[0] + low[1] + top[0] + top[1]) / 4
        const ground = ends.map(([x, z], i) => Math.max(groundAt(x, z, low[i]! + .02), lowest)) as [number, number]
        out.push({ mass, a: at(u0, 0), b: at(u1, 0), normal, low, high: top, ground, ceiling: ceilingOver(...at((u0 + u1) / 2, .1), y) })
      }
      const base = Math.max(s.bottom, lowest)
      let low: End = deepest > -Infinity && !(hidden.length && deepest <= base) ? [Math.max(base, ground[0]), Math.max(base, ground[1])] :
        [base, base]
      for (const [bottom, top] of hidden) {
        if (bottom >= middle) break
        if (Math.max(...top) <= Math.max(...low) + .001) continue
        if (bottom > Math.min(...low) + .001) emit(low, [Math.min(bottom, high[0]), Math.min(bottom, high[1])])
        low = [Math.max(low[0], top[0]), Math.max(low[1], top[1])]
      }
      if (low[0] < high[0] || low[1] < high[1]) emit([Math.min(low[0], high[0]), Math.min(low[1], high[1])], high)
    }
  }
  return out
}

// Neighbours in one plane join into one face, so that the light map has few
// seams and windows can be spread evenly.
function join<B extends string>(faces: Face<B>[]) {
  const key = ({ normal: [x, z], a, mass, ceiling }: Face<B>) =>
    `${x.toFixed(3)} ${z.toFixed(3)} ${(a[0] * x + a[1] * z).toFixed(2)} ${mass.building} ${!!mass.ground} ${ceiling?.toFixed(2)}`
  const lines = new Map<string, Face<B>[]>()
  for (const f of faces) {
    const line = lines.get(key(f))
    if (line) line.push(f)
    else lines.set(key(f), [f])
  }
  const close = (p: number, q: number) => Math.abs(p - q) < .012
  const out: Face<B>[] = []
  for (const line of lines.values()) {
    const [nx, nz] = line[0]!.normal
    // Coordinates from left to right, seen from the front.
    const along = ([x, z]: readonly [number, number]) => x * nz - z * nx
    const slant = (f: Face<B>, [l, r]: End) => (r - l) / Math.max(.01, along(f.b) - along(f.a))
    const goesOn = (f: Face<B>, g: Face<B>) => close(along(f.b), along(g.a)) &&
      close(f.low[1], g.low[0]) && close(f.high[1], g.high[0]) && close(f.ground[1], g.ground[0]) &&
      close(slant(f, f.low), slant(g, g.low)) && close(slant(f, f.high), slant(g, g.high))
    line.sort((p, q) => along(p.a) - along(q.a))
    const joined: Face<B>[] = []
    for (const f of line) {
      const last = joined.find(g => goesOn(g, f))
      if (!last) joined.push(f)
      else Object.assign(last, { b: f.b, low: [last.low[0], f.low[1]], high: [last.high[0], f.high[1]],
        ground: [last.ground[0], f.ground[1]] })
    }
    out.push(...joined)
  }
  return out
}

export function upright<B extends string>(survey: Survey<B>): readonly Face<B>[] {
  return join(survey.masses.flatMap(m => facesOf(m, survey)))
}
