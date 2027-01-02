import { Vector3 } from 'three'
import { Frame, type Fabric, type Paint } from '../fabric.ts'
import type { Text } from '../../ui/locale.ts'
import { moulding, rows, type Spot2 } from '../outlines.ts'
import { blocks, type Building } from './buildings.ts'
import { faces, type Face } from './faces.ts'
import { sill, type Finish, type Skins } from './finishes.ts'
import { sluices } from './layout.ts'
import { level } from './level.ts'
import { mx, mz, scale } from './plan.ts'
import { roomAt, type Look } from './rooms/table.ts'

const outdoors: Record<Building, Look> = {
  dormitory: [{ finish: 'board', level: 4.2 }, { finish: 'lime' }],
  kitchen: [{ finish: 'cast' }],
  lobby: [{ finish: 'cast', level: 2.4 }, { finish: 'lime', tint: 0xf4f3ea }],
  quarters: [{ finish: 'board', level: 4.7 }, { finish: 'lime', tint: 0xf6f3e8 }],
  outlets: [{ finish: 'board' }],
  control: [{ finish: 'cast' }],
  watch: [{ finish: 'cast' }],
  stairwell: [{ finish: 'board' }],
  workshop: [{ finish: 'cast' }],
  canteen: [{ finish: 'board', upTo: .9 }, { finish: 'lime' }],
  office: [{ finish: 'cast', upTo: .6 }, { finish: 'lime', tint: 0xf3f4ec }],
  portal: [{ finish: 'rough' }],
  pier: [{ finish: 'board' }],
  annex: [{ finish: 'board' }],
  powerhouse: [{ finish: 'cast' }],
  dam: [{ finish: 'rough' }],
  terrace: [{ finish: 'stone' }],
}

// Covered places that are not rooms.
const bare: Look = [{ finish: 'board' }]
const covered: Partial<Record<keyof Text, Look>> = { underpass: [{ finish: 'rough' }], north: [{ finish: 'rough' }] }

// Faces in these areas look different, in plan units: the training wall along
// the spillway, the wall behind the switchyard and the penstock's ledge.
const special: readonly (readonly [look: Look, x0: number, z0: number, x1: number, z1: number])[] = [
  [[{ finish: 'board' }], 340, 370, 510, 379],
  [[{ finish: 'rough' }], 723, 455, 807, 569],
]

function lookOf({ mass, a, b, normal, low, high, ceiling }: Face): Look {
  const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const [u, v] = [x / scale + 9, z / scale - 43]
  const own = special.find(([, x0, z0, x1, z1]) => u > x0 && u < x1 && v > z0 && v < z1)
  if (own && ceiling === undefined) return own[0]
  const y = Math.min(...low) + .1
  if (ceiling !== undefined) {
    const before = { x: x + normal[0] * .3, y, z: z + normal[1] * .3 }, zone = level.zone(before)
    return zone === 'underpass' ? covered.underpass! : roomAt(before.x, y, before.z)?.wall ?? covered[zone] ?? bare
  }
  if (mass.ground) {
    const rise = Math.max(...high) - Math.min(...low)
    return rise < .6 ? [{ finish: 'slab' }] : [{ finish: rise > 2 && u > 690 ? 'rough' : 'board' }]
  }
  return outdoors[mass.building!]
}

// Draw a face in its layers. Their edges follow the ground where it slopes.
function dress(fabric: Fabric, skins: Skins, face: Face) {
  const { a, b, low, high, ground, normal, ceiling, mass } = face
  const f = new Frame(fabric, ...a, normal)
  const length = Math.hypot(b[0] - a[0], b[1] - a[1])
  const eaves = ceiling === undefined ? Math.max(...high) : undefined
  const paint: Paint = { ground, eaves, shift: mass.building === undefined ? 0 : (mass.building.length * 1.7) % 3 }
  // Nobody comes near the upper walls or sees the outer ones well.
  if (Math.min(...low) > 6.2) paint.grain = 4
  // It reaches a little into the ground, or light shows below it.
  let from = low.map((y, i) => y - ground[i]! < .02 ? y - .02 : y) as [number, number]
  for (const { finish, tint = 0xffffff, upTo, level: end, edge } of lookOf(face)) {
    const to = [0, 1].map(i => Math.min(high[i]!, end ?? (upTo === undefined ? Infinity : ground[i]! + upTo))) as [number, number]
    if (to[0] - from[0] < .01 && to[1] - from[1] < .01) continue
    to[0] = Math.max(to[0], from[0])
    to[1] = Math.max(to[1], from[1])
    // Boards begin at the floor: the picture of the wood does not repeat upwards.
    const { tile } = skins.oak, lift = finish === 'oak' ? { lift: (Math.ceil(from[0] / tile) + .12) * tile - from[0] } : {}
    fabric.quad(skins[finish], f.at(0, from[0], 0), f.at(length, from[1], 0), f.at(0, to[0], 0), f.at(length, to[1], 0),
      { ...paint, ...lift, tint })
    // A line ends the painted part of a room, and a skirting its foot.
    if (upTo && ceiling !== undefined && length > .3 && Math.abs(ground[0] - ground[1]) < .01) {
      if (to[0] < high[0] - .1)
        f.box(skins.steel, length / 2, to[0], .006, length, .035, .022, { tint: edge ?? tint, cast: false, step: 2 })
      if (low[0] - ground[0] < .02)
        f.box(skins.steel, length / 2, ground[0] + .055, .006, length, .11, .03, { tint: edge ?? 0x9b958b, cast: false, step: 2 })
    }
    from = to
  }
}

// How the tops of the walls end: a flat roof that stands out, a coping or
// stones on a retaining wall.
type Top = { out: number, deep: number, finish: Finish, tint?: number }
const slab: Top = { out: .5, deep: .2, finish: 'cast', tint: sill }
const coping: Top = { out: .07, deep: .14, finish: 'cast', tint: sill }
const tops: Partial<Record<Building, Top>> = {
  dormitory: { ...slab, out: .7 }, canteen: { ...slab, out: .6 }, quarters: { ...slab, out: .6 }, control: slab, office: slab,
  lobby: { ...slab, out: .4 }, watch: slab, kitchen: { ...slab, out: .35 }, workshop: { ...slab, out: .35 },
    powerhouse: { ...slab, out: .3 },
}

function copings(fabric: Fabric, skins: Skins) {
  const edges = new Map<string, Face[]>()
  for (const face of faces) {
    const { mass: { building, solid, ground }, high, ceiling } = face
    if (ground || !building || building === 'pier' || ceiling !== undefined || Math.abs(high[0] - solid.top) > .01) continue
    const lot = blocks.find(b => b.lot.building === building && Math.abs(b.lot.top - high[0]) < .01)
    if (!lot) continue
    const key = `${building} ${high[0].toFixed(2)}`
    edges.set(key, [...edges.get(key) ?? [], face])
  }
  // Copings fall a little towards the roof, so that those on both sides of a
  // thin wall meet in a ridge.
  // Where two rows cross, neither may lie in the plane of the other. Raise
  // each by a hair until its upper and its lower side are the only ones there.
  const taken: number[] = []
  const free = (y: number) => taken.every(t => Math.abs(t - y) > .0044)
  for (const [key, list] of edges) {
    const building = key.split(' ')[0] as Building
    const { out, deep, finish, tint } = tops[building] ?? coping
    for (const { edges: row, closed } of rows(list)) {
      let y = list[0]!.high[0]
      while (!free(y - .02) || !free(y + deep)) y += .0045
      taken.push(y - .02, y + deep)
      moulding(fabric, skins[finish], row, closed, [[-.02, y - .02], [out, y - .02 + .03 * out], [out, y + deep],
        [-.22, y + deep - .025]] satisfies Spot2[],
        { tint: tint ?? 0xffffff, eaves: y + deep + .05, grain: 6 })
    }
  }
}

// Roofs keep the light out of the rooms below. Few of them are ever seen.
function roofs(fabric: Fabric, skins: Skins) {
  const lie = (x0: number, z0: number, x1: number, z1: number, y: number, finish: Finish, tint: number) => {
    const p = (x: number, z: number) => new Vector3(mx(x), y, mz(z))
    fabric.quad(skins[finish], p(x0, z1), p(x1, z1), p(x0, z0), p(x1, z0), { grain: .8, tint, cast: true })
  }
  for (const { lot, solid } of blocks) {
    const [x0, z0, x1, z1] = [solid.x0 / scale + 9, solid.z0 / scale - 43, solid.x1 / scale + 9, solid.z1 / scale - 43]
    const wild = lot.building === 'terrace' || lot.building === 'portal'
    lie(x0, z0, x1, z1, solid.top, wild ? 'earth' : 'rough', wild ? 0xffffff : 0xb9bdb2)
  }
}

// The wall of the outlet works has three arches in it. It is drawn with them.
const hasGates = ({ a, b, normal }: Face) => normal[0] < -.9 && Math.abs(a[0] - sluices.x) < .01 && Math.min(a[1], b[1]) > sluices.z - .1 &&
  Math.max(a[1], b[1]) < mz(404) + .1

export function walls(fabric: Fabric, skins: Skins) {
  for (const face of faces) if (!hasGates(face)) dress(fabric, skins, face)
  copings(fabric, skins)
  roofs(fabric, skins)
}
