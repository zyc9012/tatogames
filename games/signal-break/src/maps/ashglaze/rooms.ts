import { Vector3 } from 'three'
import { Frame, type Fabric, type Paint } from '../fabric.ts'
import type { Solid } from '../geometry.ts'
import { cells, elevations, groundBelow, indoors, type Elevation } from './elevations.ts'
import { timber, type Skins } from './finishes.ts'
import { lattice } from './joinery.ts'
import { lintels, partitions, rooms } from './layout.ts'
import { mx, mz, planSize, scale } from './plan.ts'
import { plaster } from './structures.ts'
import type { Kit } from './kit.ts'

type Room = keyof typeof rooms

const cream = 0xf2ead8
// Painted dadoes, the usual finish of workshops and stairwells.
const dado: Partial<Record<Room, number>> = {
  boilers: 0xa3bda9, landing: 0xa3bda9, eastWing: 0xa3bda9, corner: 0xa3bda9, studio: 0xa9b7bd, westStair: 0xa3bda9, westWing: 0xb9b39c,
  kitchen: 0xb4c4bf,
}
const paneled = new Set<Room>(['parlour', 'study'])

// The inner side of a house wall, up to the ceiling. Returns false outdoors.
export function lining(fabric: Fabric, skins: Skins, e: Elevation) {
  const room = indoors(e)
  if (!room) return false
  const f = new Frame(fabric, ...e.a, e.normal)
  const length = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1])
  const top = [Math.min(e.high[0], rooms[room].bottom + .02), Math.min(e.high[1], rooms[room].bottom + .02)] as const
  // Panels stand off the wall. Where it does not go on, they cover its edge.
  const goesOn = ([x, z]: readonly [number, number]) => elevations.some(o => o !== e && o.normal[0] === e.normal[0] &&
    o.normal[1] === e.normal[1] && [o.a, o.b].some(p => Math.hypot(p[0] - x, p[1] - z) < .01))
  const quad = (finish: 'lime' | 'brick' | 'plank', low: readonly [number, number], high: readonly [number, number], out: number,
    tint: number) => {
    if (high[0] - low[0] < .02 && high[1] - low[1] < .02) return
    const ends = [e.a, e.b].map(p => out && !goesOn(p)), u0 = ends[0] ? -out : 0, u1 = length + (ends[1] ? out : 0)
    const paint: Paint = { tint, grain: 20, ground: [low[0] - 2, low[1] - 2], shift: e.a[0] * .3 }
    fabric.quad(skins[finish], f.at(u0, low[0], out), f.at(u1, low[1], out), f.at(u0, high[0], out), f.at(u1, high[1], out), paint)
    // Close it at the side, just behind the panels of the next wall if it has any.
    for (const [i, u, from, to] of [[0, u0 + .004, 0, out], [1, u1 - .004, out, 0]] as const) if (ends[i])
      fabric.quad(skins[finish], f.at(u, low[i], from), f.at(u, low[i], to), f.at(u, high[i], from), f.at(u, high[i], to), paint)
  }
  const rise = Math.min(top[0] - e.low[0], top[1] - e.low[1])
  if (room === 'kiln' || room === 'arch' || rise < 1.4) {
    quad(room === 'kiln' ? 'brick' : 'lime', e.low, top, 0, room === 'kiln' ? 0xc8b4a6 : 0xffffff)
    return true
  }
  const height = paneled.has(room) ? 1.02 : 1.28
  const line = [e.low[0] + height, e.low[1] + height] as const
  quad('lime', line, top, 0, cream)
  if (paneled.has(room)) quad('plank', e.low, line, .02, 0xdfcab3)
  else quad('lime', e.low, line, 0, dado[room] ?? cream)

  if (length < .25) return true
  const tilt = Math.atan2(e.low[1] - e.low[0], length)
  const long = length / Math.cos(tilt)
  const strip = (y: number, h: number, d: number) =>
    f.box(skins.plank, length / 2, (e.low[0] + e.low[1]) / 2 + y, d / 2, long, h, d, { tint: 0xc8b29c, cast: false }, 0, tilt)
  strip(.06, .13, .03)
  if (paneled.has(room)) {
    strip(height, .05, .05)
    const count = Math.round(length / .62)
    for (let i = 0; i <= count; i++)
      if (count) f.box(skins.plank, .03 + (length - .06) * i / count, e.low[0] + height / 2, .025, .06, height - .1, .02,
        { tint: 0xc8b29c, cast: false })
  } else strip(height, .02, .012)
  return true
}

const covered = (x: number, z: number) => !!cells[Math.floor(z / scale + 32) * planSize + Math.floor(x / scale + 43)]?.floor

// Neighbouring slabs overlap, so each ceiling hangs at a level of its own.
function ceiling(fabric: Fabric, skins: Skins, room: Room, s: Solid, level: number) {
  const p = (x: number, z: number) => new Vector3(x, s.bottom + .004 * level, z)
  const brick = room === 'kiln'
  fabric.quad(brick ? skins.brick : skins.plank, p(s.x0, s.z0), p(s.x1, s.z0), p(s.x0, s.z1), p(s.x1, s.z1),
    { tint: brick ? 0xa39084 : timber, grain: 12 })
  if (brick) return

  // Beams span the shorter way, in line with those of the next room. Leave out
  // those buried in the walls.
  const alongX = s.x1 - s.x0 < s.z1 - s.z0
  const [span, length] = alongX ? [s.x1 - s.x0, s.z1 - s.z0] : [s.z1 - s.z0, s.x1 - s.x0]
  const start = alongX ? s.z0 : s.x0
  const pitch = 1.15
  const wide = .13 + .008 * level
  for (let at = pitch * Math.ceil((start + .1) / pitch) - start; at < length - .1; at += pitch) {
    let from: number | undefined
    for (let t = 0; t <= span + .1; t += .15) {
      const open = t < span && (alongX ? covered(s.x0 + t, s.z0 + at) : covered(s.x0 + at, s.z0 + t))
      if (open) from ??= t
      else if (from !== undefined) {
        const [a, b] = [from - .1, t]
        from = undefined
        if (b - a < .6) continue
        const middle = (a + b) / 2
        fabric.box(skins.plank, alongX ? s.x0 + middle : s.x0 + at, s.bottom - .07 - .004 * level, alongX ? s.z0 + at : s.z0 + middle,
          alongX ? b - a : wide, .17, alongX ? wide : b - a, { tint: 0xbda995, cast: false })
      }
    }
  }
}

// Timber casings line a doorway below its lintel.
function doorway(fabric: Fabric, skins: Skins, s: Solid) {
  const kiln = s.x1 <= rooms.kiln.x1 && s.x0 > rooms.kiln.x0 && s.z1 <= rooms.kiln.z1
  plaster(fabric, kiln ? skins.brick : skins.lime, s, { tint: kiln ? 0xffffff : cream, grain: 12, ground: [0, 0], eaves: undefined },
    { lid: false, inset: .004 })
  const p = (x: number, z: number) => new Vector3(x, s.bottom, z)
  fabric.quad(kiln ? skins.brick : skins.plank, p(s.x0, s.z0), p(s.x1, s.z0), p(s.x0, s.z1), p(s.x1, s.z1),
    { tint: timber, grain: 12, cast: false })
  const alongX = s.x1 - s.x0 > s.z1 - s.z0
  const [length, deep] = alongX ? [s.x1 - s.x0, s.z1 - s.z0] : [s.z1 - s.z0, s.x1 - s.x0]
  if (length > 3.4) return
  const f = new Frame(fabric, alongX ? s.x0 : s.x1, s.z1, alongX ? [0, 1] : [1, 0])
  // The ground may fall away outside: by a step, or by a whole storey.
  const grounds = [-.02, .02 - deep].map(out => f.at(length / 2, 0, out)).map(({ x, z }) => groundBelow(x, s.bottom - .1, z))
  const floor = Math.min(...grounds.filter(y => y > Math.max(...grounds) - .5))
  const paint = { tint: 0xc3ac97 }
  for (const u of [.052, length - .052]) f.box(skins.plank, u, (floor + s.bottom) / 2, -deep / 2, .09, s.bottom - floor, deep + .09, paint)
  f.box(skins.plank, length / 2, s.bottom - .04, -deep / 2, length, .09, deep + .1, paint)
}

// Papered windows that only pretend to look out. They bring daylight in, more
// than their panes show: blue uniforms would look black by the lamps alone.
const daylight = 0xf8e8d0
const skylight = [1, .9, .77] as const
const windows: readonly (readonly [x: number, z: number, nx: number, nz: number, y: number, w: number, h: number])[] = [
  [260, 536, 0, 1, 5.85, 1.5, 1.15], [291, 532, 0, 1, 5.7, 1.4, 1.3], [249, 646, 1, 0, 5.7, 1.2, 1.35], [249, 663, 1, 0, 5.7, 1.2, 1.35],
  [533, 651, 0, -1, 6.65, 1.3, 1.35], [551, 651, 0, -1, 6.65, 1.3, 1.35], [569, 651, 0, -1, 6.65, 1.3, 1.35],
  [587, 651, 0, -1, 6.65, 1.3, 1.35],
  [622.6, 651, 0, -1, 6.65, 1.3, 1.35], [519, 603.6, -1, 0, 6.7, 1.5, 1.6], [701, 353, 0, 1, 4.95, 1.4, 1],
  [719, 371, -1, 0, 4.75, 1.3, 1.2],
  [729, 401, -1, 0, 4.75, 1.3, 1.3],
]

const pendants: readonly (readonly [x: number, z: number, room: Room])[] = [
  [259, 556, 'parlour'], [290, 568, 'parlour'], [318, 575, 'parlour'], [270, 656, 'westWing'], [324, 661.5, 'westStair'],
  [482, 604, 'studio'],
  [507, 612, 'boilers'], [507, 541, 'boilers'], [507, 668, 'boilers'], [542, 641, 'eastWing'], [578, 641, 'eastWing'], [607, 625, 'corner'],
  [699, 373, 'kitchen'], [709, 402, 'study'], [598, 362, 'arch'], [598, 386, 'arch'], [430, 98, 'kiln'], [436, 118, 'kiln'],
]

export function interiors(kit: Kit) {
  const { fabric, skins } = kit
  for (const [i, room] of (Object.keys(rooms) as Room[]).entries()) {
    ceiling(fabric, skins, room, rooms[room], i % 4)
    // Its edge shows between the walls and the eaves outside, not below the ceiling.
    const edge = { ...rooms[room], bottom: rooms[room].bottom + .02 }
    plaster(fabric, room === 'kiln' ? skins.brick : skins.lime, edge, { ground: [0, 0], grain: 4 },
      { lid: false, inset: .012 + .003 * (i % 4) })
  }
  for (const s of lintels) doorway(fabric, skins, s)
  for (const s of partitions)
    plaster(fabric, skins.lime, s, { tint: cream, grain: 14, ground: [0, 0], eaves: undefined },
      { lid: s.top - s.bottom < 1.5, inset: .008 })
  for (const [x, z, nx, nz, y, w, h] of windows) {
    const f = new Frame(fabric, mx(x), mz(z), [nx, nz])
    lattice(f, skins, 0, y, w, h, 'lit', 0xb8a390)
    f.pane(skins.glow, 0, y, .018, w - .1, h - .1, { tint: daylight })
    kit.shine(f.at(0, y, .12), 18, .5, skylight, f.out)
  }
  // The kiln has no windows.
  for (const [x, z, room] of pendants) {
    const { bottom } = rooms[room], low = bottom - (room === 'arch' ? .5 : .02)
    const at = (y: number) => new Vector3(mx(x), y, mz(z))
    if (room === 'arch') fabric.rod(skins.iron, at(low - .02), at(bottom), .012, { tint: 0x55534e, cast: false }, 6)
    kit.pendant(mx(x), low, mz(z), room === 'arch' ? 8 : room === 'kiln' ? 22 : 15)
  }
}
