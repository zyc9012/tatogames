import type { Site } from '../../simulation/device.ts'
import type { Start } from '../../simulation/player.ts'
import type { Model, ModelName } from '../bodies.ts'
import { block, carve, ladder, made, turned, type Material, type Point, type Solid, type Surface } from '../geometry.ts'
import { shut } from '../roofs.ts'
import { bodyOf } from './bodies.ts'
import { blocks, slants } from './buildings.ts'
import { bank, dock, dormitory, drainCeiling, channel, floors, hall, mx, mz, plot, scale, stairs, yard } from './plan.ts'

export function spot(x: number, z: number, y: number): Point {
  return { x: mx(x), y, z: mz(z) }
}

export const starts: Record<'attacker' | 'defender', Start> = {
  attacker: { ...spot(829, 236, dock), yaw: 0 },
  defender: { ...spot(238, 590, channel), yaw: 0 },
}

// The survey marks whole courts, not rings. Corners run clockwise.
const outline = (...points: [number, number][]) => points.map(([x, z]): [number, number] => [mx(x), mz(z)])
export const courts: Record<Site, [number, number][]> = {
  a: outline([438, 635], [510, 635], [510, 672], [487, 691], [438, 691]),
  b: outline([107, 117], [182, 117], [182, 197], [107, 197]),
}
export const sites: Record<Site, Point> = { a: spot(474, 663, yard), b: spot(143, 152, yard + .12) }

function wall(x0: number, z0: number, x1: number, z1: number, base: number, height: number) {
  return plot('wall', x0, z0, x1, z1, base, base + height)
}

// A ceiling, lintel or walkable slab, open below.
function slab(x0: number, z0: number, x1: number, z1: number, bottom: number, top: number) {
  return plot('deck', x0, z0, x1, z1, bottom, top)
}

// Floors that people walk on as well as under: the slabs over the drain and
// the platform for lifting machines, above A.
export const culverts = [
  slab(345, 144, 367, 193, drainCeiling, yard), slab(345, 217, 367, 236, drainCeiling, yard),
  slab(345, 236, 367, 245, drainCeiling, yard), slab(345, 105, 360, 137, drainCeiling, bank),
]
export const plates = [
  slab(561, 588, 579, 601, hall - .25, hall), slab(556, 601, 600, 641, hall - .25, hall), slab(556, 641, 590, 660, hall - .25, hall),
].map(plate => made('sheet', plate))
// A ladder leads up through a hatch in its far corner, between two beams.
export const hatch = slab(584.6, 631.4, 591.8, 639.4, hall - 1, hall + 1)
export const climb = ladder(hatch.x1 - .03, (hatch.z0 + hatch.z1) / 2, { x: -1, z: 0 }, dock, hall)
export const balcony = plates.flatMap(plate => carve(plate, hatch))
export const decks = [...culverts, ...balcony]

// The buildings that cross the drain close its ceiling.
export const crossings = [
  plot('building', 345, 137, 367, 144, drainCeiling, 6.6), plot('building', 345, 193, 367, 217, drainCeiling, 6.6),
  plot('building', 345, 256, 367, 283, drainCeiling, 6.6), plot('building', 360, 106, 363, 138, drainCeiling, 6.6),
]

const head = 2.35

// Every room has one flat ceiling, except for the vault of the generator
// hall. Lintels hang from it over the doors.
export const rooms = {
  dormitory: slab(131, 24, 283, 75, 7, 7.4),
  entry: slab(281, 35, 362, 76, 6.3, 7.4),
  kitchen: slab(316, 74, 362, 139, 6.2, 6.6),
  lobby: slab(462, 19, 540, 80, 6.2, 6.6),
  television: slab(538, 19, 707, 57, 5.2, 5.7),
  canteen: slab(71, 264, 249, 358, 4.8, 5.9),
  watch: slab(303, 299, 341, 384, 5.8, 6.5),
  watchSouth: slab(259, 380, 340, 462, 4.8, 6.5),
  stairwell: slab(313, 215, 369, 299, 5.8, 6.6),
  gallery: slab(394, 376, 463, 476, 4.7, 7.8),
  relays: slab(297, 462, 456, 528, 5.8, 7.8),
  relayStairs: slab(456, 474, 469, 520, 5.8, 7.8),
  portal: slab(140, 567, 209, 633, 4.4, 6.6),
  annex: slab(750, 518, 794, 605, 7.7, 8.2),
  wing: slab(565, 658, 618, 704, 7.7, 8.2),
}

export const lintels = [
  // Dormitory and kitchen.
  slab(165, 44, 175, 64, dormitory + head, 7), slab(254, 47, 258, 65, dormitory + head, 7), slab(360, 80, 363, 101, bank + head, 6.6),
  // Lobby and television room.
  slab(462, 77, 540, 80, 5.7, 6.2), slab(538, 26, 545, 53, dock + head, 5.7), slab(592, 32, 596, 47, dock + head, 5.7),
  slab(680, 55, 696, 64, dock + head, 5.7),
  // Canteen.
  slab(73, 264, 97, 268, yard + 2.6, 5.9), slab(162, 264, 177, 268, yard + 2.45, 5.9), slab(222, 356, 245, 363, yard + 2.6, 5.9),
  // Watch room, its stairwell and the relay hall.
  slab(338, 319, 341, 356, yard + 2.3, 6.5), slab(288, 399, 291, 420, yard + 2.4, 6.5), slab(304, 456, 326, 462, yard + 2.4, 6.5),
  slab(315, 296, 334, 299, bank + head, 6.6), slab(367, 217, 373, 236, yard + 2.5, 6.6),
  slab(415, 376, 443, 380, channel + 3.1, 7.8), slab(415, 468, 443, 475, yard + 2.7, 7.8), slab(380, 524, 456, 528, yard + 3.3, 5.8),
  slab(453, 517, 469, 520, bank + 2.4, 5.8),
  // Generator hall and its annex.
  slab(752, 518, 778, 521, dock + 2.5, 8.2), slab(752, 605, 792, 611, 7.7, 11.4), slab(618, 677, 621, 702, 7.7, 11.4),
  slab(567, 660, 590, 663, hall + 2.45, 8.2),
]

// The aqueduct crosses the way into the repair yard on two arches. They
// spring at 2.45 m. Bullets meet the curve in short level pieces.
export const arches = { x0: 252, x1: 264, spring: yard + 2.45, spans: [[94, 134], [150, 190]] as const, top: 8.7 }
function arcade() {
  const pieces = 7
  return arches.spans.flatMap(([z0, z1]) => {
    const radius = (z1 - z0) / 2
    return Array.from({ length: pieces }, (_, i) => {
      const [a, b] = [i / pieces, (i + 1) / pieces].map(u => radius * (1 - Math.cos(u * Math.PI / 2))) as [number, number]
      const depth = radius - (a + b) / 2
      const y = arches.spring + Math.sqrt(radius ** 2 - depth ** 2) * scale
      return [[z0 + a, z0 + b], [z1 - b, z1 - a]].map(([from, to]) => plot('building', arches.x0, from!, arches.x1, to!, y, arches.top))
    }).flat()
  })
}
// The thin shell over the generator hall, from wall to wall.
export const vault = { x0: 619, x1: 794, z0: 609, z1: 704, spring: 10.5, rise: 1.8 }
export const shell = Array.from({ length: 10 }, (_, i) => {
  const [from, to] = [i, i + 1].map(k => vault.z0 + (vault.z1 - vault.z0) * k / 10) as [number, number]
  const y = vault.spring + vault.rise * (1 - ((i + .5) / 5 - 1) ** 2)
  return slab(vault.x0, from, vault.x1, to, y, y + .25)
})

export const trough = plot('building', 250, 24, 266, 262, arches.top, 10.05)
export const aqueduct = [...arcade(), trough]

// The gates of the outlet works stand a little way inside three arches. Each
// is cut out of the wall, so that shots hit the steel. Metres along the wall
// from its north end to both sides of the arch.
export const sluices = {
  x: mx(676), z: mz(226), depth: .36, spring: yard + 2.9, rise: 2.5,
  spans: [[1.2, 6.6], [8.3, 13.7], [15.4, 20.8]] as const, ledge: 8.2,
}
const niches = sluices.spans.flatMap(([from, to]) => {
  const { x, z, depth, spring, rise } = sluices
  const half = (to - from) / 2, middle = z + (from + to) / 2, pieces = 6
  return [block('wall', x, z + from, x + depth, z + to, yard - .5, spring), ...Array.from({ length: pieces }, (_, i) => {
    const y = (i + .5) / pieces, wide = half * Math.sqrt(1 - y * y)
    return block('wall', x, middle - wide, x + depth, middle + wide, spring + rise * i / pieces, spring + rise * (i + 1) / pieces)
  })]
})
// Above the gates the wall stands back behind a walkway.
niches.push(plot('wall', 676, 226, 676 + 8 * .62, 404, sluices.ledge + .22, 9.6))
// The works rise higher behind a ledge above the gates.
export const upperWorks = plot('building', 681, 226, 789, 417, 9.6, 11.7)

// Four concrete corners in the repair yard carry the runway of a crane.
const runway = yard + 4.3
export const frame = {
  piers: [
    wall(102.5, 112, 122, 116.5, yard, 4.3), wall(102.5, 116.5, 107, 134.5, yard, 4.3),
    wall(163.5, 112, 183, 116.5, yard, 4.3), wall(178.5, 116.5, 183, 134.5, yard, 4.3),
    wall(102.5, 195.5, 122, 200, yard, 4.3), wall(102.5, 177, 107, 195.5, yard, 4.3),
    wall(163.5, 195.5, 183, 200, yard, 4.3), wall(178.5, 177, 183, 195.5, yard, 4.3),
  ],
  beams: [
    slab(102.5, 112, 183, 116.5, runway, runway + .75), slab(102.5, 195.5, 183, 200, runway, runway + .75),
    slab(102.5, 116.5, 107, 195.5, runway, runway + .75), slab(178.5, 116.5, 183, 195.5, runway, runway + .75),
  ],
}

// Walls inside the buildings. The art treats each group differently.
export const partitions = [
  // The open corner of the relay hall, beside the top of its stairs.
  plot('building', 453, 520, 456, 528, yard, 5.8),
  plot('building', 162, 264, 177, 268, yard, yard + 1.05), plot('building', 338, 319, 341, 356, yard, yard + 1),
]
export const parapets = [
  // The walkway above the spillway, and the back alley above the drain.
  wall(373, 276, 377, 318, channel - 3, yard + 1.1 + 3), wall(377, 313.5, 555, 318, yard, 1.1),
  wall(416, 103.5, 493, 106, bank, 1), wall(363, 102.5, 416, 106, bank, 3.4),
]
export const rails = [
  // The strip beside the ramp, the stairwell of the hall and the platform.
  // Its north end is open to the west: cases lead up there from A.
  wall(827, 352, 829.5, 474, dock, .9), wall(736, 611, 738.5, 650, hall, 1),
  ...[wall(556, 601, 557.5, 660, hall, 1), wall(561, 588, 579, 589.5, hall, 1), wall(577.5, 589.5, 579, 601, hall, 1),
    wall(579, 601, 600, 602.5, hall, 1)].map(plate => made('sheet', plate)),
]
// Tubes round the hatch hide nobody. They stand back from its edge, or heads
// would catch on them, and leave the end of the ladder free.
export const guard = [[588, 631], [584.2, 631], [584.2, 639.8], [590, 639.8]] as const
const tubes = guard.slice(1).map(([x1, z1], i): Solid => {
  const [x0, z0] = guard[i]!
  return { ...plot('rail', Math.min(x0, x1) - .3, Math.min(z0, z1) - .3, Math.max(x0, x1) + .3, Math.max(z0, z1) + .3, hall, hall + 1),
    open: true }
})
// The pipe that feeds the turbines: from the dam over the strip, round a bend
// and along the ledge into the powerhouse.
const pipeLine = [[912, 464], [759, 464], [740, 470.5], [733.6, 489], [733.6, 607]] as const
const [pipeRadius, pipeHeight] = [1.12, 8.9]
export const penstock = {
  // The piers that carry it along the ledge: place on the plan, width and depth.
  piers: [[797, 464.6, .9, 1.7], [765, 464.6, .9, 1.7], [733.6, 504, 1.7, .9], [733.6, 552, 1.7, .9]] as const,
  radius: pipeRadius, y: pipeHeight, line: pipeLine.map(([x, z]) => [mx(x), mz(z)] as const),
  // Five layers of boxes come close enough to a circle up there.
  bodies: pipeLine.slice(1).flatMap((b, i) => {
    const a = pipeLine[i]!, [x0, z0, x1, z1] = [mx(a[0]), mz(a[1]), mx(b[0]), mz(b[1])]
    return [-.8, -.4, 0, .4, .8].map(up => {
      const y = pipeHeight + pipeRadius * up, half = pipeRadius / 5
      return made('barrel', turned('container', (x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) + .3,
        2 * pipeRadius * Math.sqrt(1 - up * up), Math.atan2(z1 - z0, x1 - x0), y - half, y + half))
    })
  }),
}

// Fixed things that are drawn with what they belong to: those piers, the hood
// over the stoves and the bench in the lobby.
const fixtures = [
  ...penstock.piers.map(([x, z, w, d]) =>
    block('wall', mx(x) - w / 2, mz(z) - d / 2, mx(x) + w / 2, mz(z) + d / 2, bank, pipeHeight - pipeRadius * .55)),
  made('sheet', slab(352.2, 108.8, 360, 136, bank + 2.12, 6.2)), plot('crate', 466.4, 29.4, 469.1, 52.6, bank + .4, bank + .455),
]

// The gallery of the living quarters over the walkway, and canopies over doors
// and windows. Each hangs above anything that a player can reach.
export const porch = slab(434, 276, 562, 286, 4.6, 4.8)
export const canopies = [
  [311.4, 101, 317, 115, 3.79], [411.4, 173, 417, 187, 3.79], [598, 147.4, 610, 162.6, 2.64], [676, 64, 700, 74.4, 4.99],
  [787, 194, 796.6, 222, 5.24], [750, 508.4, 780, 518, 5.04], [600, 394.4, 622, 404, 4.04], [598, 499, 614, 506.2, 4.84],
  [261.6, 598.4, 268, 613.6, 2.64],
  [188.4, 257.6, 255.6, 264, 4.24], [111.6, 257.6, 156.4, 264, 4.24],
].map(([x0, z0, x1, z1, y]) => slab(x0!, z0!, x1!, z1!, y!, y! + .12))

// Slats over the platform. Shots pass between them.
export const slats = Array.from({ length: 17 }, (_, i) => {
  const z = 589.5 + 4.3 * i
  return made('sheet', plot('beam', z < 600 ? 560 : 555, z, z < 600 ? 580 : z < 642 ? 602 : 591, z + 2.4, hall + 2.9, hall + 2.95))
})
export const gate = plot('gate', 142, 569, 145, 631, channel, 4.4)

// The generators stand where the plan has three pillars: a square base, the
// round stator and the exciter on top.
export const generators = { bases: [[646, 658], [684, 697], [722, 735]] as const, radius: .75, z: 658 }
export const machines = generators.bases.flatMap(([x0, x1]) => {
  const x = (x0 + x1) / 2, half = generators.radius
  return [
    made('concrete', plot('wall', x0, 651, x1, 665, hall - .1, hall + .42)),
    ...[...[0, 1, 2, 3].map(i => turned('container', mx(x), mz(generators.z), 2 * half * Math.cos(Math.PI / 8),
      2 * half * Math.sin(Math.PI / 8),
      i * Math.PI / 4, hall + .42, hall + 2.25)),
    ...[0, 1, 2, 3].map(i => turned('container', mx(x), mz(generators.z), .92 * Math.cos(Math.PI / 8), .92 * Math.sin(Math.PI / 8),
      i * Math.PI / 4, hall + 2.25, hall + 3.05)),
    plot('container', x - 2.4, 655.6, x + 2.4, 660.4, hall + 3.05, hall + 3.6)].map(steel => made('iron', steel)),
  ]
})

export type PropKind = 'case' | 'precast' | 'runner' | 'drum' | 'segment' | 'cabinet' | 'van' | 'counter' | 'locker' | 'planter' |
  'transformer' | 'kiosk' | 'beam' | 'console' | 'pots' | 'television' | 'leaning' | 'table' | 'bunk' | 'sleepers' | 'chair' |
  'washer' | 'books' | 'steamers' | 'tub' | 'riser' | 'bench'
export interface Prop {
  kind: PropKind
  // The outline on the map. Players and bullets meet the parts in bodies.ts.
  solid: Solid
  models?: readonly Model[]
  // Not in the plan, so the map in the corner leaves it out.
  extra?: true
}

const materials: Record<PropKind, Surface> = {
  case: 'crate', precast: 'wall', runner: 'container', drum: 'container', segment: 'container', cabinet: 'container', van: 'container',
  counter: 'wall', locker: 'container', planter: 'wall', transformer: 'container', kiosk: 'wall', beam: 'wall', console: 'container',
  pots: 'wall', television: 'crate', leaning: 'crate', table: 'crate', bunk: 'container', sleepers: 'crate', chair: 'crate',
  washer: 'container', books: 'crate', steamers: 'crate', tub: 'wall', riser: 'container', bench: 'crate',
}
// The transformer is full of oil.
const stuffs: Record<PropKind, Material> = {
  case: 'wood', precast: 'concrete', runner: 'iron', drum: 'barrel', segment: 'iron', cabinet: 'sheet', van: 'sheet',
  counter: 'brick', locker: 'sheet', planter: 'concrete', transformer: 'barrel', kiosk: 'brick', beam: 'concrete', console: 'sheet',
  pots: 'clay', television: 'wood', leaning: 'wood', table: 'wood', bunk: 'sheet', sleepers: 'timber', chair: 'wood',
  washer: 'sheet', books: 'wood', steamers: 'wood', tub: 'clay', riser: 'iron', bench: 'wood',
}

function put(kind: PropKind, x0: number, z0: number, x1: number, z1: number, base: number, height: number): Prop {
  return { kind, solid: made(stuffs[kind], plot(materials[kind], x0, z0, x1, z1, base, base + height)) }
}

function angled(kind: PropKind, x: number, z: number, width: number, depth: number, degrees: number, base: number, height: number): Prop {
  return {
    kind,
    solid: made(stuffs[kind],
      turned(materials[kind], mx(x), mz(z), width * scale, depth * scale, degrees * Math.PI / 180, base, base + height)),
  }
}

// Round things keep a square outline a little inside their rim.
function drum(x: number, z: number, base: number, height = .9): Prop {
  return put('drum', x - 2.4, z - 2.4, x + 2.4, z + 2.4, base, height)
}

// A chair or something else from the kit, by its place, turn and scale.
const pieces = { Chair: [.56, .56, .87], Stool: [.54, .46, .62], Carton: [.48, .44, .66], Gas: [.36, .36, .63], Bucket: [.48, .48, .33],
  Barrow: [.5, .42, 1.3] } as const
function piece(name: keyof typeof pieces & ModelName, x: number, z: number, base: number, degrees = 0): Prop {
  const [w, d, height] = pieces[name], yaw = degrees * Math.PI / 180
  return {
    kind: 'chair', extra: true, solid: turned('crate', mx(x), mz(z), w, d, -yaw, base, base + height),
    models: [{ name, ...spot(x, z, base), yaw, scale: 1 }],
  }
}

const extra = (prop: Prop): Prop => ({ ...prop, extra: true })
// Round furniture that the plan does not show.
const round = (kind: PropKind, x: number, z: number, radius: number, base: number, height: number) =>
  extra(put(kind, x - radius / scale, z - radius / scale, x + radius / scale, z + radius / scale, base, height))
const bunkAt = (x: number, z: number) => extra(put('bunk', x - 8, z, x + 8, z + 7, dormitory, 1.75))

export const props: readonly Prop[] = [
  // Repair yard (B).
  put('runner', 109, 118.5, 128, 137.5, yard + .12, 1.5), put('case', 158, 118, 178, 137, yard + .12, 1.7),
  put('precast', 155, 173, 177, 194, yard + .12, 1.85), put('precast', 157, 162, 176, 172, yard + .12, 1.1),
  angled('case', 152, 188.5, 6, 15, -3, yard + .12, 1.1), put('sleepers', 53, 134, 63, 157, yard, 1.08),
  angled('cabinet', 247.6, 197, 7, 13.6, -8, yard, 1.6), put('case', 65, 223, 72, 231, yard, 1),
  { ...angled('van', 91, 62, 37, 17, 12, bank, 1.7),
    models: [{ name: 'Car', ...spot(91, 62, bank), yaw: Math.PI * (1 / 2 - 12 / 180), scale: [1.18, 1.22, 1.2] }] },
  drum(80, 44, bank), put('case', 70, 72, 80, 82, bank, 1.05), put('case', 82, 73, 94, 81, bank, .8),
  put('case', 100, 50, 106, 56, bank, .85),

  // Dormitory and kitchen.
  put('counter', 352, 47, 360, 74, bank, .95), put('washer', 344, 39, 353, 47, bank, 1.1),
  put('counter', 354, 112, 360, 137, bank, .95), put('counter', 331, 130, 354, 137, bank, .95), put('locker', 318, 83, 323, 101, bank, 1.9),
  round('steamers', 337, 133.4, .3, bank + .95, .54), round('steamers', 344, 133.8, .24, bank + .95, .32),
  bunkAt(187, 31.4), bunkAt(211, 26.4), bunkAt(228.5, 26.4), bunkAt(245.4, 26.4),
  extra(put('table', 226, 65, 239, 71.4, dormitory, .76)), piece('Stool', 229.5, 62, dormitory, 20),
  piece('Stool', 236.6, 61.6, dormitory, 160),
  extra(put('locker', 288, 37.2, 312, 41, bank, 1.9)), piece('Chair', 203.6, 68.4, dormitory, 40), piece('Stool', 316, 40.4, bank, 10),

  // Television room and the loading platform.
  put('television', 635, 26, 645, 35, dock, 1.25), drum(663, 27, dock), put('books', 696, 28, 704, 50, dock, 1.9),
  round('tub', 470.6, 25.4, .3, bank, .56), round('tub', 470.6, 56.6, .3, bank, .56),
  piece('Chair', 606, 27.4, dock, 20), piece('Chair', 616, 27, dock, -14), piece('Chair', 554, 27.6, dock, 8),
  piece('Stool', 565, 27.4, dock, 80),
  put('case', 652, 66, 661, 77, channel, 1.3), angled('case', 654, 84, 10, 11, 6, channel, 1.1),

  // Forecourt, spillway and gallery.
  put('pots', 662, 262, 672, 272, yard, .92), put('pots', 667, 273, 675, 283, yard, .92),
  angled('precast', 630, 328, 15, 15, 40, yard, 1.6), angled('precast', 618, 354, 14, 13, 38, yard, 1.05),
  angled('segment', 629, 345, 12.4, 9, -30, yard, 1.55), angled('precast', 634, 363, 15, 14, 3, yard, 1.75),
  put('kiosk', 579, 391, 595, 404, yard, 2.7), put('beam', 380, 365, 402, 373, channel, .95),
  angled('planter', 379.5, 310, 10, 5, 30, yard, .7),
  put('case', 374, 196, 389, 211, yard, 1.3), put('case', 396, 443, 407, 454, yard, 1.2),

  // Watch room and its stairwell, the dock and the canteen.
  round('riser', 337.4, 220.2, .17, yard, 4.3), round('riser', 341.8, 219.6, .1, yard, 4.3),
  round('steamers', 133.6, 270.8, .27, yard + 1.05, .65), round('steamers', 140, 270.6, .27, yard + 1.05, .54),
  round('steamers', 146.6, 270.8, .27, yard + 1.05, .65), round('steamers', 153, 270.6, .27, yard + 1.05, .43),
  put('case', 305, 300, 318, 314, yard, .92), put('table', 327, 412, 338, 435, yard, .8), piece('Chair', 322, 424, yard, 90),
  put('case', 273, 381, 287, 396, yard, 1.25), angled('case', 281, 447.5, 12, 14, 8, yard, 1.2),
  put('counter', 130, 268, 161, 283, yard, 1.05), put('counter', 131, 283, 150, 290, yard, .8), put('counter', 101, 343, 131, 354, yard, 1),
  put('counter', 158, 349, 191, 355, yard, 1), put('locker', 73, 328, 78, 355, yard, 1.9), put('case', 200, 313, 207, 330, yard, 1.1),
  put('case', 236, 311, 246, 328, yard, 1.4), drum(241.4, 333, yard), angled('leaning', 186, 297, 28, 1, 62, yard, 1.7),
  extra(put('table', 103, 304, 119, 311, yard, .76)), piece('Stool', 107, 314.6, yard, 30), piece('Stool', 115, 314.4, yard, 200),
  piece('Chair', 126, 308, yard, -90), piece('Carton', 78, 324, yard, 12), piece('Bucket', 128, 340, yard),

  // Relay hall: cabinets along two walls.
  extra(put('cabinet', 334, 523, 378, 528, yard, 2.05)), extra(put('cabinet', 299, 490, 304, 512, yard, 2.05)),

  // Switchyard (A).
  angled('precast', 434, 641, 21, 20, -30, yard, 1.6), angled('case', 452, 630, 17, 14, -8, yard, 1.35),
  angled('transformer', 501, 645, 20, 16, -20, yard, 2.1), angled('precast', 515, 635, 8, 17, -40, 2.2, 1.1),
  angled('case', 511, 681, 17, 16, 14, dock, 1.9), angled('case', 498, 693, 17, 11, -34, dock, 1.2),
  put('precast', 515, 521, 546, 537, dock, 1.45), put('case', 532, 511, 543, 521, dock, 1.35),
  put('case', 533, 500, 544, 510, dock, 1.3), put('case', 546, 500, 556, 510, dock, 1.1),
  angled('case', 564.5, 579.5, 11, 13, 5, dock, 1.45), angled('case', 574.5, 581.5, 10, 10, -8, dock, 1.8),
  // Three equal jumps up to the platform.
  angled('case', 545.9, 594.4, 8.6, 8.8, 5, dock, .83), angled('case', 555.6, 595.2, 9, 9.6, -3, dock, 1.67),
  put('cabinet', 395, 561, 402, 591, yard, 1.25), put('cabinet', 395, 607, 402, 637, yard, 1.25),
  put('planter', 395.5, 598, 401, 604, yard, .7),
  angled('case', 370, 679, 19, 11, 3, dock, 1.2), angled('case', 378, 720, 17, 16, 20, dock, 1.6),
  angled('case', 390, 733, 15, 14, 14, dock, 1.2),

  // Attackers' side.
  put('kiosk', 683, 437, 709, 453, channel, 3.2), put('case', 683, 453, 692, 470, channel, 1.2), drum(627, 560, dock), drum(861, 194, dock),
  put('pots', 785, 251, 791, 266, dock, .92), piece('Carton', 793.4, 292, dock, 8), piece('Gas', 862, 293.4, dock),
  piece('Barrow', 860, 224, dock, -100),
  piece('Gas', 736, 122, channel), piece('Bucket', 797, 173, channel), piece('Barrow', 246, 257, yard, -70), piece('Gas', 247.6, 221, yard),

  // Generator hall.
  put('console', 657, 607, 684, 616, hall, .92), put('console', 695, 607, 721, 616, hall, .92),
  angled('console', 689, 701.5, 58, 9, 180, hall, .92), drum(741.4, 646.6, hall),
  extra(put('bench', 567, 680, 571.6, 700, hall, .86)),
]

export const structures: readonly Solid[] = [
  ...decks, ...crossings, ...Object.values(rooms), ...lintels, ...shell, ...aqueduct, ...frame.piers, ...frame.beams,
  ...partitions, ...parapets, ...rails, ...tubes, climb, ...slats, porch, ...canopies, gate, ...machines, upperWorks, ...penstock.bodies,
  ...fixtures,
]
// The parapet beside the ramp to the spillway stands out over it by a hand's
// breadth. This keeps shoulders clear of its lower edge on the way up.
const shoulder: Solid = { ...wall(827, 352, 828, 474, channel, dock - channel), open: true }
// The steel post at the open corner of the dormitory.
const cornerPost = made('iron', plot('container', 133.8, 72, 135, 73.2, dormitory, 7))
export const solids: readonly Solid[] = [
  shoulder, cornerPost, ...floors, ...niches.reduce<Solid[]>((all, hole) => all.flatMap(s => carve(s, hole)), blocks.map(b => b.solid)),
  ...slants.map(b => b.solid), ...structures, ...stairs, ...props.flatMap(bodyOf),
]
shut(solids, [...floors, ...decks])
