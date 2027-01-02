import { Vector3 } from 'three'
import type { Paint } from '../fabric.ts'
import { footprint, topAt, type Outline, type Solid } from '../geometry.ts'
import type { Kit } from './details.ts'
import { ceilingOver } from './faces.ts'
import type { Finish } from './finishes.ts'
import { bridge, ceilings, galleries, holes, lintels, partitions, terraces } from './layout.ts'
import { above, below, crust, divide, head, mx, mz, stop, yard as yardLevel, type Storey } from './plan.ts'
import { downstairs, roomAt } from './rooms.ts'

interface Coat { finish: Finish, tint?: number }
const yard: Coat = { finish: 'yard', tint: 0xefe4d6 }
const tar: Coat = { finish: 'yard', tint: 0xa39c92 }
const tread: Coat = { finish: 'timber', tint: 0xd2c7b9 }

const middle = (outline: Outline) => outline.reduce<readonly [number, number]>(([x, z], p) =>
  [x + p[0] / outline.length, z + p[1] / outline.length], [0, 0])

// A flat or sloping piece as seen from above, with north up the texture.
function lay({ fabric, skins }: Kit, { finish, tint = 0xffffff }: Coat, outline: Outline, height: (x: number, z: number) => number,
  paint: Paint) {
  // Points run against the clock seen on the map, so that the face looks up.
  const [first, ...rest] = outline.map(([x, z]) => new Vector3(x, height(x, z), z)) as [Vector3, ...Vector3[]]
  if (rest.length === 3) return fabric.quad(skins[finish], first, rest[0]!, rest[2]!, rest[1]!, { ...paint, tint })
  for (let i = 1; i < rest.length; i++) fabric.quad(skins[finish], first, rest[i - 1]!, rest[i]!, rest[i]!, { ...paint, tint })
}

function floorOf(s: Solid): Coat {
  const [x, z] = middle(footprint(s)), y = topAt(s, x, z) + .1
  // The lanes and the landing are boarded, and the mine begins below them.
  if (s === below.floors[0]) return downstairs.mine.floor
  return ceilingOver(x, z, y) === undefined ? yard : roomAt(x, y, z)?.floor ?? yard
}

function floors(kit: Kit) {
  const beds = new Set([...above.flights, ...below.flights])
  for (const s of [...above.floors, ...below.floors]) {
    if (beds.has(s)) continue
    const [x, z] = middle(footprint(s))
    lay(kit, floorOf(s), footprint(s), (px, pz) => topAt(s, px, pz), { cast: false,
      grain: ceilingOver(x, z, topAt(s, x, z) + .1) === undefined ? 9 : 13 })
  }
  for (const s of galleries) lay(kit, tread, footprint(s), () => s.top, { grain: 13, cast: false })
  for (const s of terraces) lay(kit, tar, footprint(s), () => s.top, { grain: 8, cast: true })
  lay(kit, tread, footprint(bridge), () => bridge.top, { grain: 13, cast: false })
}

// Each step is a tread that stands out a little over its upright. Open ends
// show the side of the step.
function steps(kit: Kit, { stairs, flights }: Storey) {
  const { fabric, skins } = kit
  for (const bed of flights) {
    const own = stairs.filter(s => s.x0 > bed.x0 - .01 && s.x1 < bed.x1 + .01 && s.z0 > bed.z0 - .01 && s.z1 < bed.z1 + .01)
    const alongX = Math.abs(bed.dx) > Math.abs(bed.dz), sign = Math.sign(alongX ? bed.dx : bed.dz)
    const rise = Math.min(...own.map(s => s.top - s.bottom)) - .01
    const deep = own[0]!.top > divide && own[0]!.x0 < mx(530) ? 'cast' : 'timber'
    for (const s of own) {
      const at = (x: number, y: number, z: number) => new Vector3(x, y, z)
      const { x0, x1, z0, z1, top } = s, tint = deep === 'cast' ? 0xc4c1b8 : 0xcbb79d
      lay(kit, { finish: deep, tint }, footprint(s), () => top, { grain: 11, cast: false })
      // The upright looks down the stair.
      const front = alongX ? (sign > 0 ? [at(x0, 0, z0), at(x0, 0, z1)] : [at(x1, 0, z1), at(x1, 0, z0)])
        : sign > 0 ? [at(x1, 0, z0), at(x0, 0, z0)] : [at(x0, 0, z1), at(x1, 0, z1)]
      const [a, b] = front as [Vector3, Vector3], up = (p: Vector3, y: number) => p.clone().setY(y)
      fabric.quad(skins[deep], up(a, top - rise), up(b, top - rise), up(a, top), up(b, top),
        { tint, grain: 11, turn: true, ground: [s.bottom, s.bottom] })
      const length = a.distanceTo(b)
      fabric.box(skins[deep], (a.x + b.x) / 2, top - .026, (a.z + b.z) / 2, length - .02, .044, .05,
        { tint: deep === 'cast' ? 0xb1aea6 : 0xa99578 }, alongX ? Math.PI / 2 : 0)
    }
  }
}

// What closes the rooms from above, seen from below.
function undersides(kit: Kit) {
  const { fabric, skins } = kit
  const under = (x0: number, z0: number, x1: number, z1: number, y: number, { finish, tint = 0xffffff }: Coat, grain = 9) => {
    const p = (x: number, z: number) => new Vector3(x, y, z)
    fabric.quad(skins[finish], p(x0, z0), p(x1, z0), p(x0, z1), p(x1, z1), { grain, tint, cast: true })
  }
  const boards: Coat = { finish: 'timber', tint: 0xb5a798 }
  const covering = (s: Solid): Coat => roomAt((s.x0 + s.x1) / 2, s.bottom - .2, (s.z0 + s.z1) / 2)?.ceiling ?? boards
  for (const s of ceilings) under(s.x0, s.z0, s.x1, s.z1, s.bottom, s.bottom > divide ? deepCeiling(s) : covering(s), 13)
  for (const s of [...lintels, ...galleries, bridge]) under(s.x0, s.z0, s.x1, s.z1, s.bottom, covering(s))
  // The floors of the works close the haulage way and the chamber.
  for (const [x0, z0, x1, z1] of [[head.x0 - 1, head.z1, head.x1 + 1, 298], [404, 298, 480, 457]] as const)
    under(mx(x0), mz(z0), mx(x1), mz(z1), crust, boards, 11)
  // The heads of the doors in the hut and up on the walkway.
  for (const s of [...partitions.filter(s => s.surface === 'building' && s.bottom > yardLevel), { ...holes[0]!, bottom: holes[0]!.top }])
    under(s.x0, s.z0, s.x1, s.z1, s.bottom, boards)
  // The sills of openings without glass and the tops of low walls.
  for (const s of partitions) if (s.surface === 'wall' || s.top < divide)
    lay(kit, { finish: 'cast', tint: 0xc4c1b8 }, footprint(s), () => s.top, { grain: 9 })
}

// Ceilings high in the mine still belong to the room below them.
const deepCeiling = (s: Solid): Coat => roomAt((s.x0 + s.x1) / 2, stop, (s.z0 + s.z1) / 2)?.ceiling ?? downstairs.mine.ceiling

export function ground(kit: Kit) {
  floors(kit)
  steps(kit, above)
  steps(kit, below)
  undersides(kit)
}
