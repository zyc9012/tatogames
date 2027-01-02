import { Vector3 } from 'three'
import { choices } from '../choices.ts'
import { Frame, type Fabric } from '../fabric.ts'
import { topAt } from '../geometry.ts'
import { elevations, indoors, type Elevation } from './elevations.ts'
import type { Skins } from './finishes.ts'
import { barred, door, downpipe, lattice, shopfront, type Light } from './joinery.ts'
import { props, structures } from './layout.ts'
import { level } from './level.ts'
import { lookAt, recesses, type Look } from './looks.ts'
import { stairs } from './plan.ts'
import type { Lot } from './town.ts'

type Zone = ReturnType<typeof level.zone>

// One straight wall along open ground, made of every piece of floor below it.
export interface Front {
  frame: Frame
  lot: Lot | undefined
  length: number
  top: number
  zone: Zone
  look: Look | undefined
  pieces: { from: number, to: number, low: readonly [number, number] }[]
  ground(u: number): number
  // Whether a stretch is clear of stairs, rails, props and other walls.
  clear(u0: number, u1: number, y0: number, y1: number, reach?: number): boolean
  // Stretches already taken by doors and windows.
  taken: [u0: number, u1: number, y0: number, y1: number][]
}

const obstacles = [...structures, ...stairs, ...props.map(p => p.solid)]
const near = (p: readonly [number, number], q: readonly [number, number]) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < .02
// Walls over the mouths of the drain do not reach the ground.
const grounded = (e: Elevation) => !!e.floor && e.low[0] < topAt(e.floor, ...e.a) + .1

export function fronts(fabric: Fabric) {
  const faces = elevations.filter(e => grounded(e) && !indoors(e) && e.high[0] - e.low[0] > 1.4 && e.high[1] - e.low[1] > 1.2)
  const joins = (l: Elevation, r: Elevation) => l.lot === r.lot && near(l.b, r.a) && Math.abs(l.high[1] - r.high[0]) < .05 &&
    l.normal[0] * r.normal[0] + l.normal[1] * r.normal[1] > .999
  const used = new Set<Elevation>()
  const out: Front[] = []
  for (const face of faces) {
    if (used.has(face)) continue
    let first = face
    const seen = new Set([face])
    for (;;) {
      const left = faces.find(o => !used.has(o) && !seen.has(o) && joins(o, first))
      if (!left) break
      seen.add(left)
      first = left
    }
    const pieces: Front['pieces'] = []
    let length = 0
    let top = 0
    for (let e: Elevation | undefined = first; e; e = faces.find(o => !used.has(o) && joins(e!, o))) {
      used.add(e)
      const to = length + Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1])
      pieces.push({ from: length, to, low: e.low })
      length = to
      top = Math.max(top, ...e.high)
    }
    const frame = new Frame(fabric, ...first.a, first.normal)
    const ground = (u: number) => {
      const p = pieces.find(q => u <= q.to) ?? pieces.at(-1)!
      return p.low[0] + (p.low[1] - p.low[0]) * Math.min(1, Math.max(0, (u - p.from) / (p.to - p.from)))
    }
    const spot = frame.at(length / 2, ground(length / 2) + .1, .3)
    const middle = frame.at(length / 2, 0, 0)
    out.push({
      frame, lot: first.lot, length, top, zone: level.zone(spot), pieces, ground, taken: [],
      look: first.lot && lookAt(middle.x, middle.z, first.normal),
      clear(u0, u1, y0, y1, reach = .5) {
        const [p, q] = [frame.at(u0, y0, .03), frame.at(u1, y1, reach)]
        const [x0, x1, z0, z1] = [Math.min(p.x, q.x), Math.max(p.x, q.x), Math.min(p.z, q.z), Math.max(p.z, q.z)]
        return !obstacles.some(s => s.x0 < x1 && s.x1 > x0 && s.z0 < z1 && s.z1 > z0 && s.bottom < y1 && s.top > y0)
      },
    })
  }
  return out
}

const market = new Set<Zone>(['mid', 'upperMid', 'lowerMid', 'ramp', 'short', 'lowerYard'])
const courts = new Set<Zone>(['wellCourt', 'north', 'highWalk', 'a', 'long', 'wellRoad', 'arch'])
const works = new Set<Zone>(['south', 'woodLane', 'southWest', 'pit', 'packing', 'shards', 'b'])
const doors = [0xd6bca4, 0xc6ada0, 0xcf9f8a, 0xb2beb4, 0xc6bbad]
const granite = 0xd0d2ce

// Whether another wall goes on in the same plane past one end of this one.
export function carriesOn(walls: readonly Front[], { frame, length }: Front, right: boolean) {
  const end = frame.at(right ? length : 0, 0, 0)
  return walls.some(({ frame: f, length: l }) =>
    f !== frame && f.out.dot(frame.out) > .999 && f.at(right ? 0 : l, 0, 0).distanceTo(end) < .02)
}

type Stretch = readonly [from: number, to: number]

// The stone foot of a wall follows the ground and stops at doors and shops. It
// reaches past the ends of the wall, so that two of them meet around a corner.
function foot(fabric: Fabric, skins: Skins, walls: readonly Front[], w: Front, openings: readonly Stretch[]) {
  const { frame: f, length, pieces } = w
  const out = .046
  const [left, right] = [carriesOn(walls, w, false) ? 0 : out, carriesOn(walls, w, true) ? 0 : out]
  for (const [i, { from, to, low }] of pieces.entries()) {
    const slope = (low[1] - low[0]) / (to - from)
    const y = (u: number) => low[0] + (u - from) * slope
    let start = from
    for (const [open, shut] of [...openings, [to, to] as const]) {
      const [u0, u1] = [start, Math.min(to, open)]
      start = Math.max(start, Math.min(to, shut))
      if (u1 - u0 < .12) continue

      const [p, q] = [u0 ? u0 : -left, u1 < length - .01 ? u1 : length + right]
      fabric.quad(skins.stone, f.at(p, y(p) - .02, out), f.at(q, y(q) - .02, out), f.at(p, y(p) + .47, out), f.at(q, y(q) + .47, out),
        { tint: granite, grain: 12, ground: [y(p), y(q)], cast: false })
      // The ledges on top overlap where the ground bends and cross at corners.
      const [a, b] = [u0 && u0 === from ? u0 - .05 : p, u1 === to && u1 < length - .01 ? u1 + .05 : q]
      const odd = .003 * (i % 2) + (Math.abs(f.out.x) > .5 ? .006 : 0)
      f.box(skins.stone, (a + b) / 2, y((a + b) / 2) + .475 + odd, .018 + odd, (b - a) * Math.hypot(1, slope), .06, .1,
        { tint: 0xdcded9, cast: false }, 0, Math.atan(slope))
    }
  }
}

// The boards below the shop windows of Porcelain Street also reach the ground.
function shops({ frame: f, length }: Front): Stretch[] {
  const start = f.at(0, 0, 0)
  return recesses.flatMap(({ x0, z0, x1, z1 }) => {
    const [p, q] = [new Vector3(x0, 0, z0), new Vector3(x1, 0, z1)].map(v => v.sub(start)) as [Vector3, Vector3]
    if (Math.max(p.dot(f.out), q.dot(f.out)) < -.01 || Math.min(p.dot(f.out), q.dot(f.out)) > -.01) return []
    const [u0, u1] = [p.dot(f.right), q.dot(f.right)].sort((a, b) => a - b) as [number, number]
    return u0 > 0 && u1 < length ? [[u0 - .14, u1 + .14] as const] : []
  }).sort((a, b) => a[0] - b[0])
}

export function dressFronts(fabric: Fabric, skins: Skins) {
  const walls = fronts(fabric)
  for (const w of walls) {
    if (w.lot?.kind === 'bank' || w.lot?.kind === 'kiln') continue
    if (w.look?.bare) w.taken.push([0, w.length, -Infinity, Infinity])
    foot(fabric, skins, walls, w, w.look?.bare ? shops(w) : openings(skins, w))
  }
  return walls
}

// Give a wall its doors, windows and shops. Returns the stretches where they
// stand on the ground, from left to right.
function openings(skins: Skins, w: Front): Stretch[] {
  const { frame: f, pieces, length, top, zone, ground } = w
  if (w.lot?.kind === 'wall' || length < 1.5) return []
  const random = choices(f.at(0, 0, 0).x, f.at(0, 0, 0).z)
  const out: Stretch[] = []

  const base = Math.max(...pieces.flatMap(p => p.low))
  const tall = top - base
  const upper = Math.min(base + 3.55, top - 1.15)
  const margin = Math.min(.55, length * .12)
  const usable = length - 2 * margin
  const count = Math.max(1, Math.round(usable / random.between(2.7, 3.5)))
  const bay = usable / count
  const theme = market.has(zone) ? 'market' : courts.has(zone) ? 'court' : works.has(zone) ? 'works' : 'lane'
  const glow = (): Light => random.chance(.36) ? 'lit' : random.chance(.3) ? 'shut' : 'dark'
  const shop = theme === 'market' && length > 3 && random.chance(.62)
  const doorAt = random.chance(theme === 'court' ? .75 : theme === 'works' ? .3 : .55) ? Math.floor(random.next() * count) : -1
  const doorTint = random.pick(doors)
  const paired = random.chance(.5)

  for (let i = 0; i < count; i++) {
    const u = margin + bay * (i + .5)
    const [l, r] = [u - bay / 2 + .12, u + bay / 2 - .12]
    const y = Math.max(ground(l), ground(r))
    const flat = Math.abs(ground(l) - ground(r)) < .22
    if (shop && flat && tall > 3.1 && w.clear(l, r, y + .1, y + 2.9)) {
      w.taken.push([l, r, y, top])
      out.push([l, r])
      shopfront(f, skins, l, r, y, top, random.chance(.5) ? 'lit' : 'dark', random.pick([0x8a7566, 0x7b6d62, 0x93806f]))
      continue
    }
    const narrow = bay < 1.7
    let hooded = false
    if (i === doorAt && !narrow && Math.abs(ground(u - .75) - ground(u + .75)) < .16
      && w.clear(u - .95, u + .95, ground(u) + .1, ground(u) + 3)) {
      const height = random.between(2.2, 2.4)
      hooded = tall > 3.6 && random.chance(.75)
      w.taken.push([u - 1.3, u + 1.3, y - .2, y + (hooded ? 3.5 : 2.8)])
      const width = theme === 'works' ? 1.7 : random.between(1.2, 1.45)
      out.push([u - width / 2 - .1, u + width / 2 + .1])
      door(f, skins, u, Math.max(ground(u - .6), ground(u + .6)), { width, height, tint: doorTint, hood: hooded })
    } else if (tall > 2.6 && random.chance(theme === 'lane' ? .42 : theme === 'works' ? .3 : .5)) {
      const [ww, wh] = narrow ? [.55, .8] : [random.between(.7, .95), random.between(.75, 1)]
      const at = y + 1.95
      if (at + .75 < top && w.clear(u - ww, u + ww, at - .7, at + .8, .25)) {
        w.taken.push([u - ww / 2 - .25, u + ww / 2 + .25, at - .75, at + .75])
        barred(f, skins, u, at, ww, wh, random.chance(.3) ? 'lit' : 'dark')
      }
    }
    if (tall > 4.7 && !narrow && !hooded && (paired || i % 2 === 0) && random.chance(theme === 'works' ? .5 : .82) &&
      w.clear(u - .8, u + .8, upper - .8, upper + .8, .3)) {
      w.taken.push([u - .9, u + .9, upper - .85, upper + .85])
      lattice(f, skins, u, upper, random.between(1.05, 1.35), 1.25, glow())
    }
  }
  if (length > 4.2 && random.chance(.5) && w.clear(.2, .5, ground(.35) + .1, top - .5, .3)) {
    w.taken.push([.2, .5, 0, top])
    downpipe(f, skins, .34, ground(.34), top)
  }
  return out
}
