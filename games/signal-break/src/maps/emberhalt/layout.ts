import type { Site } from '../../simulation/device.ts'
import { drum, type Model } from '../bodies.ts'
import { block, doorLeaf, made, type Outline, type Point, type Solid } from '../geometry.ts'
import { shut } from '../roofs.ts'
import { blocks, cabin, eaves, slants, slopes, tank } from './buildings.ts'
import type { TreeKind } from './foliage.ts'
import { banks, bedAt, brow, bWindowPlot, kerbs, m, offcuts, plot, roadAt, streets } from './plan.ts'

export const starts = {
  long: { x: m(663), y: 0, z: m(390), yaw: 0 },
  south: { x: m(345), y: roadAt(345), z: m(690), yaw: Math.atan2(350 - 345, 690 - 277) },
  north: { x: m(447), y: 0, z: m(183), yaw: -Math.PI / 2 },
  tunnels: { x: m(84), y: 1.65, z: m(353), yaw: 0 },
}

// The survey marks whole courts, not rings. Corners run clockwise.
const outline = (...points: [number, number][]): Outline => points.map(([x, z]) => [m(x), m(z)])
export const courts: Record<Site, Outline> = {
  a: outline([586, 104], [635, 104], [635, 155], [598, 155], [598, 139], [586, 139]),
  b: outline([127, 60], [164, 60], [193, 77], [193, 131], [127, 131]),
}
export const sites: Record<Site, Point> = {
  a: { x: m(612), y: 3.6, z: m(129) },
  b: { x: m(159), y: 1.65, z: m(96) },
}

export const bridge = plot('deck', 469, 117, 510, 196, 3.13, 3.6)
// The west elevation continues between the two buildings above the deck.
export const bridgeWall = block('wall', bridge.x0, bridge.z0, m(471), bridge.z1, bridge.top, 7.8)

export const parapetTop = sites.a.y + .6

// What closes the gates from above. A house continues over every one except
// for the girder of the signal bridge.
export const gateRoofs = {
  mid: plot('deck', 333, 268, 368, 291, 4.45, 5.26),
  b: plot('deck', 191, 160, 203, 192, 5.55, eaves('yardWall')),
  // Project beyond both walls so that the arch does not share their plane.
  long: plot('deck', 508, 418.5, 554, 506.5, 5.85, eaves('shed')),
}

// Ceilings of the rooms and passages between the streets.
export const ceilings = {
  luggage: plot('deck', 48, 309, 140, 378, 6.1, 8.9),
  luggageEast: plot('deck', 140, 329, 249, 378, 6.1, 8.9),
  north: plot('deck', 71, 247, 97, 310, 5.35, eaves('parcels')),
  vestibule: plot('deck', 104, 378, 160, 389, 5.35, eaves('passage')),
  south: plot('deck', 126, 389, 152, 430, 5.35, eaves('passage')),
  subwayWest: plot('deck', 212, 287, 249, 329, 3.55, eaves('inn')),
  subway: plot('deck', 249, 287, 329, 329, 3.55, eaves('inn')),
}

// Two 85 cm rises put the sill out of reach from the floor. A crouched
// player clears the lintel even at the apex of the jump from either crate.
export const bWindow = {
  sill: plot('wall', ...bWindowPlot, sites.b.y, 3.35),
  lintel: plot('deck', ...bWindowPlot, 4.9, eaves('yardWall')),
}

// Hinge and free edge in survey coordinates. The leaves swing to opposite
// sides of the sill, so the walkable gap is wider than the view straight on.
function leaf(gate: keyof typeof gateRoofs, x: number, z: number, endX: number, endZ: number, bottom: number) {
  return made('wood', doorLeaf(m(x), m(z), m(endX), m(endZ), .18, bottom, gateRoofs[gate].bottom))
}

export const leaves = [
  leaf('mid', 333, 274, 348, 281.5, 0), leaf('mid', 368, 275.5, 353, 268, 0),
  leaf('b', 197.8, 160, 190.5, 175, 1.65), leaf('b', 197.8, 192, 204.7, 177.8, 1.65),
  // Both ends of the engine shed have a pair. The inner leaf on the south end
  // reaches down over the slope, not just the raised threshold.
  leaf('long', 516, 424.3, 528.3, 416.1, 0), leaf('long', 546, 421.2, 533.7, 429.4, 0),
  leaf('long', 516, 501, 528.3, 492.8, 1.58), leaf('long', 546, 498.4, 533.7, 506.6, 1.8),
]

const parapet = (x0: number, z0: number, x1: number, z1: number, base = sites.a.y) => plot('wall', x0, z0, x1, z1, base, parapetTop)

// Low walls. Follow the raised edge all the way around the platform: behind
// its cargo there is just one survey unit of clear deck.
export const parapets = [
  parapet(469, 196, 471, 225), parapet(508, 139, 510, 225), parapet(508, 137, 594, 139), parapet(594, 138, 597, 139),
  parapet(597, 138, 599, 154), parapet(597, 154, 634, 156), parapet(634, 72, 639, 103), parapet(634, 103, 636, 156),
  parapet(592, 23, 695, 25, -3), parapet(695, 25, 697, 76, -3), parapet(697, 74, 700, 76, -3),
]

// Between the road and the way to mid, in steps like the beds across from
// them. Low enough to jump over from the road, but only the last one from below.
export const roadWalls = [
  plot('wall', 333, 656, 371, 659, 1.8, 3.92), plot('wall', 371, 656, 409, 659, 1.8, 3.32), plot('wall', 409, 656, 447, 659, 1.8, 2.64),
]
// Beside the stairs that lead down from the goods platform.
export const stairWall = plot('wall', 116, 567, 119, 640, 1.65, brow + .85)

export const copings = [
  plot('wall', 378, 290, 381, 418, 1.8, 2.11), plot('wall', 632, 419, 634, 519, 0, .28), plot('wall', 694, 436, 696, 503, .72, .88),
]

// Goods wait everywhere: packing cases, trunks, and the bodies of old vans
// that were set down on sleepers.
export type PropKind = 'case' | 'trunks' | 'van'
export interface Prop {
  kind: PropKind
  solid: Solid
  models?: readonly Model[]
}
const goods = (kind: PropKind, ...spots: readonly (readonly [number, number, number, number, number, number])[]): Prop[] =>
  spots.map(spot => ({ kind, solid: plot('crate', ...spot) }))

export const props: readonly Prop[] = [
  // Beside the turntable, in the shed and in front of it, by the ramp and in both yards.
  ...goods('van', [543, 344, 587, 366, 0, 2.6], [700, 187, 718, 223, 0, 2.6], [524, 542, 544, 577, 1.8, 4.4],
    [321, 115, 366, 135, 0, 2.6], [136, 223, 166, 242, 1.65, 3.35], [243, 621, 256, 655, brow, brow + 2.18],
    [75, 697, 105, 710, roadAt(0), roadAt(0) + 2.1]),
  ...goods('case', [362, 300, 376, 317, 0, .9], [716, 376, 726, 386, 0, 1.12], [536, 431, 551, 449, 0, 1.45],
    [443, 549, 455, 561, 1.8, 3.32], [335, 558, 345, 573, 1.8, 3.2], [594, 126, 606, 138, 3.6, 5.1], [532, 78, 545, 90, 3.6, 5.5],
    [494, 205, 506, 216, 3.6, 5.2], [495, 308, 506, 321, 1.8, 3.4], [419, 150, 436, 167, 0, 2], [397, 202, 408, 213, 0, 1.32],
    [230, 184, 242, 202, 1.65, 3.35], [184, 92, 194, 104, sites.b.y, 2.5], [200, 93, 210, 103, sites.b.y, 2.5],
    [81, 18, 100, 38, 1.65, 3.95], [138, 112, 150, 124, 1.65, 3.35], [105, 234, 118, 245, 1.65, 3.1], [143, 254, 154, 265, 1.65, 3.1],
    [216, 291, 228, 303, 0, 1.6], [229, 291, 241, 303, 0, 1.6], [276, 315, 287, 327, 0, 1.45], [174, 540, 184, 556, 1.65, 3.15],
    [120, 568, 132, 580, brow, brow + .9], [133, 568, 145, 579, brow, brow + .9], [120, 581, 132, 592, brow, brow + .9],
    [123, 597, 135, 609, brow, brow + 1.65], [247, 659.5, 257, 668.5, brow, brow + 1.4]),
  ...goods('trunks', [443, 562, 455, 574, 1.8, 3.15], [313, 428, 325, 441, 1.8, 3.6], [593, 113, 606, 126, 3.6, 5.5],
    [623, 118, 633, 130, 3.6, 5.05], [520, 78, 531, 90, 3.6, 4.95], [384, 159, 402, 176, 0, 2], [218, 153, 230, 165, 1.65, 3.35],
    [66, 60, 76, 70, 1.65, 2.94], [146, 76, 159, 89, 1.65, 3.65], [106, 138, 123, 156, 1.65, 3.65], [50, 312, 72, 332, 1.65, 4.05],
    [109, 327, 120, 339, 1.65, 3.1], [202, 333, 216, 347, 1.65, 3.35]),
]

// Trees stand on the beds along the lake, where one can climb up over the
// case beside the turntable, and in a garden out of reach.
interface Tree { x: number, y: number, z: number, high: number, kind: TreeKind }
const grow = (...list: readonly (readonly [kind: TreeKind, x: number, z: number, y: number, high: number])[]): Tree[] =>
  list.map(([kind, x, z, y, high]) => ({ kind, x: m(x), z: m(z), y, high }))
export const trees = grow(
  ['gold', 738, 279, 1.22, 8.6], ['red', 724, 334, 1.22, 7.4], ['orange', 750, 398, 1.22, 8.4], ['scarlet', 746, 474, 1.22, 7.8],
  ['gold', 76, 752, bedAt(76), 7.6], ['red', 146, 754, bedAt(146), 7.8], ['gold', 212, 755, bedAt(212), 9],
  ['scarlet', 283, 754, bedAt(283), 7.6], ['gold', 347, 755, bedAt(347), 8.4], ['orange', 422, 763, bedAt(422), 7.4],
)
export const garden = grow(
  ['gold', 652, 532, 6.2, 8.4], ['red', 700, 524, 6.2, 7.2], ['scarlet', 668, 590, 6.2, 7.6], ['orange', 742, 590, 6.2, 8],
)
// What stands about at the edge of the goods platform: milk churns on it, and
// the pole of the telegraph at its foot.
export const churns = ([[148, 571.4], [151.6, 570.4], [150.4, 574], [154, 572.8], [147.4, 575.2]] as const)
  .map(([x, z]) => ({ x: m(x), y: brow, z: m(z) }))
export const pole = { x: m(122), y: 1.65, z: m(564.8), high: 9.4 }

// The masts of the semaphores on the beds.
export const posts = ([[741, 306, 1.22, 7.6], [757, 437, 1.22, 6.8], [250, 749, bedAt(250), 7]] as const)
  .map(([x, z, y, high]) => ({ x: m(x), y, z: m(z), high }))
// Nobody gets from the parapet of the platform onto the house of the boats.
const fence: Solid = { ...plot('building', 695, 0, 768, 25, eaves('boathouse'), 9), open: true }
const stems = [
  ...trees.flatMap(({ x, y, z, high }) => drum({ x, y, z, yaw: 0 }, high * .03, 0, 3, 'crate')).map(stem => made('timber', stem)),
  ...churns.flatMap(at => drum({ ...at, yaw: 0 }, .17, 0, .65, 'container')).map(churn => made('barrel', churn)),
  ...drum({ ...pole, yaw: 0 }, .125, 0, pole.high, 'crate').map(stem => made('timber', stem)),
  ...posts.map(({ x, y, z, high }) => block('beam', x - .1, z - .1, x + .1, z + .1, y, y + high)),
]

const structures = [
  bridge, bridgeWall, ...parapets, ...roadWalls, stairWall, ...copings, ...Object.values(ceilings), ...Object.values(gateRoofs), ...leaves,
  bWindow.sill, bWindow.lintel, ...props.map(p => p.solid), ...stems, fence,
]

// Each riser is 15 cm high.
export const stairs = [
  { x0: 463, x1: 510, foot: 274, head: 252, base: 1.8, count: 12 },
  { x0: 224, x1: 249, foot: 329, head: 350, base: 0, count: 11 },
  { x0: 98, x1: 116, foot: 567, head: 635, base: 1.65, count: 17 },
].flatMap(({ x0, x1, foot, head, base, count }) => {
  const run = (head - foot) / count
  return Array.from({ length: count }, (_, i) => {
    const a = foot + i * run
    const b = foot + (i + 1) * run
    return plot('step', x0, Math.min(a, b), x1, Math.max(a, b), base - .01, base + (i + 1) * .15)
  })
})

const city = [...slants.map(b => b.solid), ...offcuts.filter(s => s.surface === 'wall'), ...banks, ...kerbs, ...blocks.map(b => b.solid)]
export const solids = [...streets, ...city, ...structures, ...stairs, ...slopes, cabin, tank.base, tank.iron]
shut(solids, [...streets, bridge])
// Nor does anybody get up to the trees on the hillside south of the road.
for (const s of [...banks, ...offcuts]) if (s.z0 > m(630)) s.shut = true
