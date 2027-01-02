import { Vector3 } from 'three'
import type { Text } from '../../ui/locale.ts'
import type { Fabric, Paint } from '../fabric.ts'
import { footprint, topAt, type Outline, type Solid } from '../geometry.ts'
import type { Finish, Skins } from './finishes.ts'
import { balcony, culverts, lintels, partitions, rooms as ceilings } from './layout.ts'
import { level } from './level.ts'
import { ceilingOver } from './faces.ts'
import { roomAt, rooms, type Room } from './rooms/table.ts'
import { dock, flights, floors, mx, mz, rim, slantedBeds, slopes, stairs, yard } from './plan.ts'

type Zone = keyof Text

const paving: Partial<Record<Zone, Finish>> = {
  dormitory: 'terrazzo', kitchen: 'terrazzo', foyer: 'terrazzo', television: 'terrazzo', canteen: 'terrazzo', turbines: 'terrazzo',
  watchRoom: 'screed', stairwell: 'screed', relays: 'screed', gallery: 'screed', hallStairs: 'screed', underpass: 'screed',
  platform: 'slab', terrace: 'slab', rearPassage: 'slab', strip: 'slab', guardPost: 'slab', spares: 'slab',
  revetment: 'gravel', penstock: 'gravel', damRamp: 'gravel', lane: 'gravel', north: 'gravel',
}

// Ground a little darker than the walls gives a soldier's outline more contrast.
const shades: Partial<Record<Finish, number>> = { yard: 0xdcdeda, slab: 0xe6e6e1, gravel: 0xe4e4de }

type Spot = readonly [x: number, z: number]
const middle = (outline: Outline) => outline.reduce<Spot>(([x, z], p) => [x + p[0] / outline.length, z + p[1] / outline.length], [0, 0])

// A flat or sloping piece as seen from above, with north up the texture.
function lay(fabric: Fabric, finish: Finish, skins: Skins, outline: Outline, height: (x: number, z: number) => number, paint: Paint) {
  // Points run against the clock seen on the map, so that the face looks up.
  const [first, ...rest] = outline.map(([x, z]) => new Vector3(x, height(x, z), z)) as [Vector3, ...Vector3[]]
  if (rest.length === 3) {
    fabric.quad(skins[finish], first, rest[0]!, rest[2]!, rest[1]!, paint)
    return
  }
  for (let i = 1; i < rest.length; i++) fabric.quad(skins[finish], first, rest[i - 1]!, rest[i]!, rest[i]!, paint)
}

function surfaceAt(x: number, y: number, z: number, s?: Solid): { finish: Finish, tint: number } {
  // The slab in the middle of the repair yard is laid with setts.
  if (s && Math.abs(s.top - yard - .12) < .001) return { finish: 'slab', tint: shades.slab! }
  const room = ceilingOver(x, z, y) === undefined || level.zone({ x, y, z }) === 'underpass' ? undefined : roomAt(x, y, z)
  if (room) return { tint: 0xffffff, ...room.floor }
  const finish = paving[level.zone({ x, y, z })] ?? 'yard'
  return { finish, tint: shades[finish] ?? 0xffffff }
}

function floor(fabric: Fabric, skins: Skins, s: Solid) {
  const outline = footprint(s)
  const [x, z] = middle(outline)
  const y = topAt(s, x, z) + .05
  const { finish, tint } = surfaceAt(x, y, z, s)
  lay(fabric, finish, skins, outline, (px, pz) => topAt(s, px, pz), { grain: ceilingOver(x, z, y) === undefined ? 9 : 15, cast: false,
    tint })
}

// The part of an outline between two values of a measure.
function between(outline: Outline, measure: (x: number, z: number) => number, from: number, to: number): Spot[] {
  const cut = (area: readonly Spot[], keep: (x: number, z: number) => number) => area.flatMap(([x, z], i): Spot[] => {
    const [u, w] = area[(i + 1) % area.length]!
    const a = keep(x, z), b = keep(u, w)
    const crossing: Spot[] = a * b < 0 ? [[x + (u - x) * a / (a - b), z + (w - z) * a / (a - b)]] : []
    return a >= -1e-9 ? [[x, z], ...crossing] : crossing
  })
  return cut(cut(outline, (x, z) => measure(x, z) - from), (x, z) => to - measure(x, z))
}

// The same corners against the clock, seen on the map.
function counter(area: readonly Spot[]) {
  const turn = area.reduce((n, [x, z], i) => { const [u, w] = area[(i + 1) % area.length]!; return n + x * w - u * z }, 0)
  return turn > 0 ? [...area].reverse() : [...area]
}

// Drop corners that hardly bend the outline: fans of triangles would overlap there.
function straighten(outline: readonly Spot[]) {
  const area = outline.filter(([x, z], i) => {
    const [u, w] = outline[(i + 1) % outline.length]!
    return Math.hypot(u - x, w - z) > .004
  })
  return area.filter(([x, z], i) => {
    const [ax, az] = area.at(i - 1)!, [bx, bz] = area[(i + 1) % area.length]!
    return Math.abs((bx - ax) * (z - az) - (bz - az) * (x - ax)) / Math.hypot(bx - ax, bz - az) > .02
  })
}

const farthest = (points: readonly Spot[]) => points.flatMap((p, i) => points.slice(i + 1).map(q => [p, q] as const))
  .sort(([p, q], [r, s]) => Math.hypot(r[0] - s[0], r[1] - s[1]) - Math.hypot(p[0] - q[0], p[1] - q[1]))[0]!

// Steps cut across a sloping bed of any shape: the upright and the tread of
// each, with a worn edge that stands out a little.
function steps(fabric: Fabric, skins: Skins, outline: Outline, measure: (x: number, z: number) => number, count: number, y0: number,
  y1: number,
  finish: Finish, tint: number) {
  const rise = (y1 - y0) / count
  for (let k = 0; k < count; k++) {
    // The outline may reach a little beyond the slope at both ends.
    const area = counter(straighten(between(outline, measure, k ? k / count : -1, k + 1 < count ? (k + 1) / count : 2)))
    if (area.length < 3) continue
    // The last tread stops a hair below the landing, in case their outlines overlap.
    const y = y0 + (k + 1) * rise - (k + 1 === count ? .003 : 0)
    lay(fabric, finish, skins, area, () => y, { grain: 9, tint, cast: false })
    // The sides of a step fill what is left between the slope of the bed and
    // the tread: a triangle, unless the outline cuts the step short.
    const bed = (px: number, pz: number) => Math.max(y0, Math.min(y, y0 + measure(px, pz) * (y1 - y0)))
    for (const [i, [x, z]] of area.entries()) {
      const [u, w] = area[(i + 1) % area.length]!
      if (Math.hypot(u - x, w - z) < .05 || Math.abs(measure(x, z) - measure(u, w)) < .5 / count) continue
      const [near, far] = [bed(x, z), bed(u, w)]
      const [a, b] = [new Vector3(x, near, z), new Vector3(u, far, w)], [c, d] = [new Vector3(x, y, z), new Vector3(u, y, w)]
      fabric.quad(skins[finish], a, b, y - near < .004 ? d : c, y - far < .004 ? c : d, { grain: 9, tint, ground: [y0, y0] })
    }
    // The foot of the whole stair may bend a little.
    const edge = area.filter(([x, z]) => Math.abs(measure(x, z) - k / count) < (k ? .004 : .03))
    if (edge.length < 2) continue
    // An edge that bends a little still makes one straight upright.
    let [a, b] = farthest(edge)
    // The upright faces down the stair.
    const far = area.find(([x, z]) => measure(x, z) > (k + .5) / count)!
    if ((b[0] - a[0]) * (far[1] - a[1]) - (b[1] - a[1]) * (far[0] - a[0]) > 0) [a, b] = [b, a]
    const up = (p: Spot, h: number) => new Vector3(p[0], h, p[1])
    fabric.quad(skins[finish], up(a, y - rise), up(b, y - rise), up(a, y), up(b, y), { grain: 9, tint, ground: [y0, y0] })
    // A darker edge: steps of the same stone as the floor could not be told apart from above.
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), worn = finish === 'terrazzo' ? 0x8f877b : tint
    fabric.box(skins[finish], (a[0] + b[0]) / 2, y - .028, (a[1] + b[1]) / 2, length - .02, .05, .05, { tint: worn },
      -Math.atan2(b[1] - a[1], b[0] - a[0]))
  }
}

// The floors at both ends of a stair follow every bend of the plan, and the top
// tread lies a hair below the landing. A strip just below closes the slits.
function seal(fabric: Fabric, skins: Skins, outline: Outline, measure: (x: number, z: number) => number, y0: number, y1: number,
  finish: Finish, tint: number) {
  for (const [end, y] of [[0, y0 - .004], [1, y1 - .008]] as const) {
    const [p, q] = farthest(outline.filter(([x, z]) => Math.abs(measure(x, z) - end) < .03)), length = Math.hypot(q[0] - p[0], q[1] - p[1])
    const [nx, nz] = [(p[1] - q[1]) / length * .06, (q[0] - p[0]) / length * .06]
    const strip: Spot[] = [[p[0] + nx, p[1] + nz], [q[0] + nx, q[1] + nz], [q[0] - nx, q[1] - nz], [p[0] - nx, p[1] - nz]]
    lay(fabric, finish, skins, counter(strip), () => y, { grain: 9, tint, cast: false })
  }
}

function flightSteps(fabric: Fabric, skins: Skins) {
  for (const bed of flights) {
    const alongX = Math.abs(bed.dx) > Math.abs(bed.dz)
    const slope = alongX ? bed.dx : bed.dz
    const rise = Math.abs(slope * (alongX ? bed.x1 - bed.x0 : bed.z1 - bed.z0))
    const foot = Math.min(bed.top, bed.top + slope * (alongX ? bed.x1 - bed.x0 : bed.z1 - bed.z0))
    const count = stairs.filter(s => !s.leaf && s.x0 >= bed.x0 - .01 && s.x1 <= bed.x1 + .01 && s.z0 >= bed.z0 - .01 && s.z1 <= bed.z1 + .01
      && s.bottom > foot - .02 && s.bottom < foot).length
    const [x, z] = [(bed.x0 + bed.x1) / 2, (bed.z0 + bed.z1) / 2]
    const roofed = ceilingOver(x, z, foot + rise) !== undefined
    const floor = roofed ? roomAt(x, foot + rise, z)?.floor : undefined
    // Boards and tiles end at the stairs, which are cast.
    const { finish = 'screed', tint = 0xffffff } = floor && /screed|terrazzo/.test(floor.finish) ? floor : {} as Partial<Room['floor']>
    const measure = (px: number, pz: number) => (topAt(bed, px, pz) - foot) / rise, stone = roofed ? finish : 'slab'
    steps(fabric, skins, footprint(bed), measure, count, foot, foot + rise, stone, tint)
    seal(fabric, skins, footprint(bed), measure, foot, foot + rise, stone, tint)
  }
}

function slantedSteps(fabric: Fabric, skins: Skins) {
  const beds = slantedBeds
  for (const { outline, count } of slopes) {
    const inner = beds.filter(b => outline.some(([x, z]) => x >= b.x0 - .01 && x <= b.x1 + .01 && z >= b.z0 - .01 && z <= b.z1 + .01))
    const heights = outline.map(([x, z]) => topAt(inner[0]!, x, z))
    const low = Math.min(...heights), high = Math.max(...heights)
    const [y0, y1] = [Math.round(low * 10) / 10, Math.round(high * 10) / 10]
    const measure = (x: number, z: number) => (topAt(inner[0]!, x, z) - y0) / (y1 - y0)
    const { finish, tint = 0xffffff } = y0 > 2 ? rooms.foyer.floor : { finish: 'slab' as const }
    steps(fabric, skins, outline, measure, count, y0, y1, finish, tint)
    seal(fabric, skins, outline, measure, y0, y1, finish, tint)
  }

  // Three sides of steps round the switchyard, mitred at both corners.
  const normals = [[rim.cos, -rim.sin], [rim.sin, rim.cos], [-rim.cos, rim.sin]] as const
  const at = (i: number, out: number): Spot => {
    const [x, z] = rim.foot[i]!
    const sides = [normals[i - 1], normals[i]].filter(n => n)
    const [nx, nz] = sides.length === 1 ? sides[0]! : [sides[0]![0] + sides[1]![0], sides[0]![1] + sides[1]![1]]
    // The open ends run on into the walls beside them.
    const [wx, wz] = i === 0 ? [-rim.sin * 9, -rim.cos * 9] : i === 3 ? [-rim.sin * 9, -rim.cos * 9] : [0, 0]
    return [mx(x + nx * out + wx), mz(z + nz * out + wz)]
  }
  for (let side = 0; side < 3; side++) for (let k = 0; k < rim.count; k++) {
    // The top tread runs on below the terrace, whose edge is not quite parallel.
    const [near, far] = [rim.depth * k / rim.count, rim.depth * (k + 1) / rim.count + (k + 1 === rim.count ? .8 : 0)]
    const y0 = yard + (dock - yard) * k / rim.count, y = yard + (dock - yard) * (k + 1) / rim.count - (k + 1 === rim.count ? .004 : 0)
    const [a, b, c, d] = [at(side, near), at(side + 1, near), at(side, far), at(side + 1, far)]
    const p = ([x, z]: Spot, h: number) => new Vector3(x, h, z)
    // Seen from the court, each side runs from left to right.
    fabric.quad(skins.slab, p(a, y0), p(b, y0), p(a, y), p(b, y), { grain: 9, ground: [yard, yard] })
    fabric.quad(skins.slab, p(a, y), p(b, y), p(c, y), p(d, y), { grain: 9, cast: false })
    fabric.box(skins.slab, (a[0] + b[0]) / 2, y - .028, (a[1] + b[1]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1]) - .02, .05, .05, {},
      -Math.atan2(b[1] - a[1], b[0] - a[0]))
  }
}

// What closes the rooms, the drain and the platform from above, seen from below.
function undersides(fabric: Fabric, skins: Skins) {
  const under = (x0: number, z0: number, x1: number, z1: number, y: number, finish: Finish, tint = 0xffffff) => {
    const p = (x: number, z: number) => new Vector3(x, y, z)
    fabric.quad(skins[finish], p(x0, z0), p(x1, z0), p(x0, z1), p(x1, z1), { grain: 9, tint, cast: true })
  }
  const works = new Set<Solid>([ceilings.stairwell, ceilings.gallery, ceilings.relays, ceilings.relayStairs, ceilings.annex,
    ceilings.portal])
  for (const s of Object.values(ceilings)) under(s.x0, s.z0, s.x1, s.z1, s.bottom, works.has(s) ? 'cast' : 'plaster')
  under(mx(345), mz(105), mx(363), mz(137), culverts[0]!.bottom, 'rough')
  under(mx(345), mz(137), mx(367), mz(283), culverts[0]!.bottom, 'rough')
  for (const s of balcony) under(s.x0, s.z0, s.x1, s.z1, s.bottom, 'cast')
  for (const s of lintels) under(s.x0, s.z0, s.x1, s.z1, s.bottom, 'cast')
  // The sills of the openings without glass.
  for (const s of partitions) if (s.top < 4) lay(fabric, 'cast', skins, footprint(s), () => s.top, { grain: 9 })
}

export function pavement(fabric: Fabric, skins: Skins) {
  const beds = new Set<Solid>([...flights, ...slantedBeds])
  for (const s of floors) if (!beds.has(s)) floor(fabric, skins, s)
  for (const s of [...culverts, ...balcony]) floor(fabric, skins, s)
  flightSteps(fabric, skins)
  slantedSteps(fabric, skins)
  undersides(fabric, skins)
}
