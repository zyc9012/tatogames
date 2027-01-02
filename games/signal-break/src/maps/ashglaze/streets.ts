import { Vector3 } from 'three'
import { footprint, topAt, type Solid } from '../geometry.ts'
import { Frame, type Fabric, type Paint, type Skin } from '../fabric.ts'
import { elevations, roomAt, type Elevation } from './elevations.ts'
import { lining } from './rooms.ts'
import type { Finish, Skins } from './finishes.ts'
import { level } from './level.ts'
import { bays, lookAt } from './looks.ts'
import { crawlway, drainCover, flights, floors } from './plan.ts'
import { blocks } from './town.ts'

type Zone = ReturnType<typeof level.zone>

const paving: Partial<Record<Zone, Finish>> = {
  south: 'mud', southWest: 'clinker', woodLane: 'clinker', kilnLane: 'clinker', b: 'clinker', kiln: 'clinker', packing: 'paver',
  garden: 'paver', north: 'paver', highWalk: 'paver', short: 'paver', a: 'paver', shards: 'paver', pit: 'mud', backAlley: 'paver',
  kitchen: 'quarry', study: 'quarry',
  parlour: 'plank', westRooms: 'plank', loggia: 'plank', windowRoom: 'plank', eastRooms: 'plank', boilers: 'plank',
}

const centre = (s: Solid) => {
  const points = footprint(s)
  const x = points.reduce((n, p) => n + p[0], 0) / points.length
  const z = points.reduce((n, p) => n + p[1], 0) / points.length
  return { x, y: topAt(s, x, z) + .1, z }
}

// Lay each piece of ground as seen from above, with north up the texture.
function pave(fabric: Fabric, skins: Skins, s: Solid) {
  const at = centre(s)
  const skin = skins[paving[level.zone(at)] ?? 'slab']
  const paint = { grain: roomAt(at.x, at.y, at.z) ? 20 : 11, cast: false }
  const p = ([x, z]: readonly [number, number]) => new Vector3(x, topAt(s, x, z), z)
  const points = footprint(s)
  if (points.length === 4) {
    fabric.quad(skin, p([s.x0, s.z1]), p([s.x1, s.z1]), p([s.x0, s.z0]), p([s.x1, s.z0]), paint)
    return
  }
  // The leg along X is the base of the triangle, whichever side it is on.
  const i = points.findIndex((q, j) => q[1] === points[(j + 1) % 3]![1])
  const [a, b, c] = [points[i]!, points[(i + 1) % 3]!, points[(i + 2) % 3]!]
  const south = a[1] > c[1]
  const [left, right] = (a[0] < b[0]) === south ? [a, b] : [b, a]
  fabric.quad(skin, p(left), p(right), p(c), p(c), paint)
}

type Ends = readonly [left: number, right: number]

// A wall from the ground to its top, cut around the shop windows in it.
function wall(fabric: Fabric, skin: Skin, { a, b, normal, low, high }: Elevation, paint: Paint) {
  const f = new Frame(fabric, ...a, normal)
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const strip = (u0: number, u1: number, bottom: Ends, top: Ends) => {
    if (u1 - u0 < .01) return
    const at = (u: number, [l, r]: Ends) => f.at(u, l + (r - l) * u / length, 0)
    fabric.quad(skin, at(u0, bottom), at(u1, bottom), at(u0, top), at(u1, top), paint)
  }
  let from = 0
  for (const hole of [...bays.north, ...bays.south]) {
    const [u0, u1] = [hole.a, hole.b].map(([x, z]) => (x - a[0]) * f.right.x + (z - a[1]) * f.right.z) as [number, number]
    const off = (hole.a[0] - a[0]) * normal[0] + (hole.a[1] - a[1]) * normal[1]
    const within = u0 >= 0 && u0 < u1 && u1 < length + .01 && hole.bottom >= Math.max(...low) && hole.top <= Math.min(...high)
    if (!within || Math.abs(off) > .01) continue
    strip(from, u0, low, high)
    strip(u0, u1, low, [hole.bottom, hole.bottom])
    strip(u0, u1, [hole.top, hole.top], high)
    from = u1
  }
  strip(from, length, low, high)
}

// Balconies look over the walls and the clay pit onto what lies behind them.
function groves(fabric: Fabric, skins: Skins) {
  for (const { solid: { x0, z0, x1, z1, top }, lot } of blocks) {
    if (lot.kind !== 'wall' && lot.kind !== 'bank') continue
    const p = (x: number, z: number) => new Vector3(x, top, z)
    fabric.quad(skins.soil, p(x0, z1), p(x1, z1), p(x0, z0), p(x1, z0), { tint: 0x8a9a62, grain: .8, cast: false })
  }
}

export function streets(fabric: Fabric, skins: Skins) {
  groves(fabric, skins)
  for (const s of floors) if (!flights.includes(s) && !crawlway.includes(s)) pave(fabric, skins, s)
  pave(fabric, skins, { ...drainCover, surface: 'paving' })

  for (const e of elevations) {
    if (lining(fabric, skins, e)) continue
    const skin = e.floor && crawlway.includes(e.floor) ? skins.stone
      : e.lot ? { house: skins.lime, wall: skins.lime, bank: skins.soil, kiln: skins.brick }[e.lot.kind]
      : Math.max(...e.high) - Math.min(...e.low) > 1.4 ? skins.lime : skins.stone
    const look = e.lot && e.floor && lookAt((e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2, e.normal)
    wall(fabric, look ? skins[look.finish] : skin, e,
      { ground: e.low, eaves: Math.max(...e.high), shift: e.lot ? e.lot.x0 * .37 : 0, tint: look?.tint ?? 0xffffff })
  }
}
