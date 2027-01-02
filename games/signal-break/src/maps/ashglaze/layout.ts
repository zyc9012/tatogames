import type { Site } from '../../simulation/device.ts'
import type { Start } from '../../simulation/player.ts'
import type { Model, ModelName } from '../bodies.ts'
import { choices } from '../choices.ts'
import { block, carve, made, turned, type Material, type Point, type Solid, type Surface } from '../geometry.ts'
import { bodyOf } from './bodies.ts'
import { recesses, shelfRows } from './looks.ts'
import { attic, drainCover, floors, mx, mz, plot, scale, stairs, upstairs } from './plan.ts'
import { shut } from '../roofs.ts'
import { blocks, cutCorners, drainRoof } from './town.ts'

export function spot(x: number, z: number, y: number): Point {
  return { x: mx(x), y, z: mz(z) }
}

export const starts: Record<'attacker' | 'defender', Start> = {
  attacker: { ...spot(75, 514, 0), yaw: 2.5 },
  defender: { ...spot(686, 266, 2.4), yaw: -1.4 },
}

// The survey marks whole courts, not rings. Corners run clockwise.
const outline = (...points: [number, number][]) => points.map(([x, z]): [number, number] => [mx(x), mz(z)])
export const courts: Record<Site, [number, number][]> = {
  a: outline([595, 480], [651, 480], [651, 566], [595, 566]),
  b: outline([352, 134], [395, 134], [407, 147], [407, 189], [395, 201], [352, 201], [340, 189], [340, 147]),
}
export const sites: Record<Site, Point> = { a: spot(623, 523, 2.75), b: spot(373.5, 167.5, 3) }

function wall(x0: number, z0: number, x1: number, z1: number, base: number, height: number) {
  return plot('wall', x0, z0, x1, z1, base, base + height)
}

// A ceiling, lintel or walkable slab, open below.
function slab(x0: number, z0: number, x1: number, z1: number, bottom: number, top: number) {
  return plot('deck', x0, z0, x1, z1, bottom, top)
}

// Decks of timber that people walk on as well as under.
export const bridge = made('wood', slab(249, 587, 276, 634, upstairs - .3, upstairs))
export const loggia = made('wood', slab(299, 587, 358, 595, upstairs - .3, upstairs))
export const stairhead = made('wood', slab(454.4, 600, 467, 621, attic - .3, attic))
export const lookout = made('wood', slab(632, 612, 645, 651, attic - .3, attic))
// The bridge has a roof of its own, high enough to stand on the rails below.
export const bridgeRoof = slab(247.4, 586, 277.6, 635, upstairs + 2.62, upstairs + 2.82)
export const decks = [bridge, loggia, stairhead, lookout, drainCover]

const head = 2.3
const westEaves = 7.4
const eastEaves = 8.4

// Every room has one flat ceiling. Lintels hang from it over the doors.
export const rooms = {
  parlour: slab(241, 529, 330, 587, upstairs + 2.8, westEaves),
  westWing: slab(247, 634, 292, 692, upstairs + 2.8, westEaves),
  westStair: slab(290, 651, 338, 672, upstairs + 2.8, westEaves),
  landing: slab(488, 637, 498, 652, attic + 2.8, eastEaves),
  studio: slab(465, 580, 498, 639, attic + 2.8, eastEaves),
  boilers: slab(496, 531, 518, 683, attic + 2.8, eastEaves),
  eastWing: slab(516, 629, 597, 653, attic + 2.8, eastEaves),
  corner: slab(597, 608, 633, 653, attic + 2.8, eastEaves),
  kitchen: slab(665, 351, 721, 393, 6, 6.4),
  study: slab(690, 389, 731, 437, 6, 6.4),
  arch: slab(587, 351, 608, 400, 6, 8.3),
  kiln: slab(414, 86, 456, 128, 6.4, 7),
}

export const lintels = [
  slab(241, 570, 245, 583, upstairs + head, westEaves),
  slab(252, 584.5, 271, 587.5, upstairs + head, westEaves),
  slab(307, 561, 321, 567, upstairs + head, westEaves),
  slab(252, 633.5, 271, 637.5, upstairs + head, westEaves),
  slab(289, 652, 292, 671, upstairs + head, westEaves),
  slab(336, 652, 340, 671, 2.4 + head, westEaves),
  slab(466.9, 582, 468.4, 637, attic + head, eastEaves),
  slab(495.6, 585, 498.2, 597, attic + head, eastEaves),
  slab(515.6, 533, 518.4, 549, 2.4 + head, eastEaves),
  slab(498, 680, 516, 683, 3 + head, eastEaves),
  slab(614, 608.6, 633, 611, attic + head, eastEaves),
  slab(630.6, 613, 633, 632, attic + head, eastEaves),
  slab(671, 350, 683, 353.4, 3 + head, 6.4),
  slab(698, 389, 722, 393, 3 + head, 6.4),
  slab(690, 411, 695.4, 431, 3 + head, 6.4),
  slab(495, 126.6, 515, 132.4, 5, 7.2),
  slab(446.6, 62, 449.4, 74, 5, 6.6),
  slab(360, 635.6, 378, 641, 4.9, 6.2),
  slab(443, 86, 456, 128, 5.6, 6.4),
]

// Lean-to roofs on posts, along the west side of both courts.
export const galleries = {
  a: slab(595, 479, 615, 566, 5.95, 6.15),
  b: slab(317, 139, 339, 222, 6.1, 6.3),
}

// Where a roof begins at its eaves and where it ends, as metres out from the
// edge of its slab, and height. The slabs mark their place on the map.
type Slope = Record<'low' | 'high', readonly [out: number, y: number]>
export function leanTo({ x0, x1, bottom }: Solid): Slope {
  return { low: [.3, bottom + .02], high: [x0 - x1, bottom + .02 + (x1 - x0 + .3) * .36] }
}
const half = (bridgeRoof.x1 - bridgeRoof.x0) / 2
export const bridgeSlope: Slope = { low: [.42, bridgeRoof.bottom - .12], high: [-half, bridgeRoof.bottom + half * .56] }

// Bullets and grenades meet the slope itself, in short level pieces.
function pitched({ x0, z0, x1, z1 }: Solid, { low, high }: Slope, side: 1 | -1) {
  const pieces = 8
  const across = (high[0] - low[0]) / pieces
  return Array.from({ length: pieces }, (_, i) => {
    const [from, to] = [i, i + 1].map(k => (side > 0 ? x1 : x0) + side * (low[0] + across * k)) as [number, number]
    const y = low[1] + (high[1] - low[1]) * (i + .5) / pieces
    return made('clay', block('deck', Math.min(from, to), z0, Math.max(from, to), z1, y - .1, y + .06))
  })
}
const slopes = new Map([
  [bridgeRoof, [...pitched(bridgeRoof, bridgeSlope, 1), ...pitched(bridgeRoof, bridgeSlope, -1)]],
  [galleries.a, pitched(galleries.a, leanTo(galleries.a), 1)], [galleries.b, pitched(galleries.b, leanTo(galleries.b), 1)],
])

export const posts = [
  wall(609, 524, 614, 530, 2.75, 3.2), wall(610, 562, 614, 566, 2.75, 3.2),
  wall(333, 142, 337, 146, 3, 3.1), wall(333, 180, 338, 184, 3, 3.1), wall(333, 218, 338, 222, 3, 3.1),
]

// Walls by use. The art treats each group differently.
export const partitions = [
  // Partitions and the wall between the studio and the outside stair, with
  // a door at the stairhead and an unglazed window on either side of it.
  wall(274, 555, 276.4, 585, upstairs, 2.8), wall(275, 532, 276.4, 537, upstairs, 2.8),
  wall(298, 566, 300.4, 587, upstairs, 2.8), wall(249, 633.5, 253, 637.5, upstairs, 2.8), wall(270, 633.5, 276, 637.5, upstairs, 2.8),
  wall(466.9, 582, 468.4, 586, attic, 2.8), wall(466.9, 586, 468.4, 595, attic, 1), wall(466.9, 595, 468.4, 603, attic, 2.8),
  wall(466.9, 617, 468.4, 622, attic, 2.8), wall(466.9, 622, 468.4, 633, attic, 1), wall(466.9, 633, 468.4, 637, attic, 2.8),
  wall(495.6, 582, 498.2, 586, attic, 2.8), wall(630.6, 610, 633, 616, attic, 2.8), wall(630.6, 629.6, 633, 632, attic, 2.8),
  wall(614, 608.6, 617, 611, attic, 2.8),
]
export const rails = [
  // The covered bridge is open above its rails, and so is the loggia. A
  // gap in the loggia's rail is a one-way drop into the alley.
  wall(249, 587, 251.4, 637, upstairs, 1), wall(273.6, 587, 276, 637, upstairs, 1),
  wall(299, 593, 322, 595, upstairs, 1), wall(331, 593, 358, 595, upstairs, 1), wall(356, 569, 358, 593, upstairs, 1),
  wall(454.4, 619.4, 467, 621, attic, 1), wall(454.4, 600, 456, 619.4, attic, 1),
  wall(632, 612, 645, 613.4, attic, 1), wall(632, 649.6, 645, 651, attic, 1),
  wall(643.4, 613.4, 645, 637, attic, 1), wall(643.4, 647, 645, 649.6, attic, 1),
].map(rail => made('wood', rail))
export const stairWalls = [
  wall(220, 529, 226, 545, -3, 6), wall(220, 545, 226, 560, -3, 7.1), wall(220, 560, 226, 587, -3, 8.2),
  wall(226, 582, 241, 587, -3, 8.2),
  wall(222, 513, 241, 515, 0, 2), wall(221, 514, 222.6, 529, 0, 2),
  wall(451.4, 548, 453, 558, 0, 3.4), wall(451.4, 558, 453, 577, 0, 4.4), wall(454.4, 577, 456, 588, 0, 5.2),
  wall(454.4, 588, 456, 600, 0, 6.1),
  wall(451.4, 577, 456, 578.6, 0, 4.4),
]
export const parapets = [
  // Parapets at the drain, the raised corner and lower mid.
  wall(347, 487.4, 358, 489, 0, 2.6), wall(358, 487.4, 368, 489, 1.45, 1.15), wall(368, 478, 369.6, 489, 0, 2.6),
  wall(352, 512, 356, 529, 1.2, 1.4),
  wall(357, 613, 388, 617, 1.2, 2.2), wall(353, 615, 357, 625, 1.2, 2.2), wall(335, 613, 339, 625, 1.2, 1.2),

  // B, the garden behind it and the shard garden above the pit.
  wall(416, 137, 420, 167, 2, 1.95), wall(416, 195, 420, 222, 2, 1.95), wall(416, 39, 420, 58, 2, 1.95),
  wall(689, 504, 691, 534, 2, 3.4), wall(700, 534, 702, 560, 2, 2), wall(690, 590, 724, 592, 0, 4),
  wall(690, 597, 692, 622, 0, 3.4), wall(632, 610.6, 651, 613, 0, 3.4), wall(649.6, 611, 652, 634, 0, 3.1),

  // The high walk's edge over the well court and its closed north end.
  wall(584, 213, 587, 251, 2, 1.95), wall(561, 184, 564, 186, 3, 1),
]
// Along the river.
export const quay = [
  wall(47, 489, 52, 616, -3, 4.15), wall(52, 531, 55, 541, -3, 4.15), wall(52, 585, 55, 611, -3, 4.15),
  wall(47, 465, 61, 489, -3, 4.15), wall(52, 611, 61, 616, -3, 4.15),
]

function curve(x0: number, z0: number, x1: number, z1: number, base: number, height: number) {
  const width = Math.hypot(x1 - x0, z1 - z0) * scale
  return turned('wall', mx((x0 + x1) / 2), mz((z0 + z1) / 2), width, .3, Math.atan2(z1 - z0, x1 - x0), base, base + height)
}

export const bends = [curve(701, 560, 698, 568, 2, 2), curve(698, 568, 690, 573.4, 2, 2), curve(690, 573, 690, 591, 2, 2)]

export type PropKind = 'crate' | 'saggars' | 'vat' | 'logs' | 'sacks' | 'bricks' | 'cart' | 'tree' | 'planter' |
  'column' | 'well' | 'piece' | 'bench' | 'table' | 'bed' | 'stove' | 'rack' | 'camphor'
export interface Prop {
  kind: PropKind
  // The outline on the map. Players and bullets meet the parts in bodies.ts.
  solid: Solid
  models?: readonly Model[]
}

const materials: Record<PropKind, Surface> = {
  crate: 'crate', saggars: 'wall', vat: 'wall', logs: 'crate', sacks: 'wall', bricks: 'wall', cart: 'crate', tree: 'crate',
  planter: 'wall', column: 'wall', well: 'wall', piece: 'crate', bench: 'crate', table: 'crate', bed: 'crate', stove: 'wall',
  rack: 'crate', camphor: 'wall',
}
const stuffs: Record<PropKind, Material> = {
  crate: 'wood', saggars: 'clay', vat: 'clay', logs: 'timber', sacks: 'sand', bricks: 'brick', cart: 'wood', tree: 'timber',
  planter: 'clay', column: 'stone', well: 'stone', piece: 'wood', bench: 'wood', table: 'wood', bed: 'wood', stove: 'brick',
  rack: 'wood', camphor: 'timber',
}

function put(kind: PropKind, x0: number, z0: number, x1: number, z1: number, base: number, height: number): Prop {
  return { kind, solid: made(stuffs[kind], plot(materials[kind], x0, z0, x1, z1, base, base + height)) }
}

// Round things keep a square collision box a little inside their rim.
function vat(x: number, z: number, base: number, height = .92): Prop {
  return put('vat', x - 2.6, z - 2.6, x + 2.6, z + 2.6, base, height)
}

function angled(kind: PropKind, x: number, z: number, width: number, depth: number, degrees: number, base: number, height: number): Prop {
  return {
    kind,
    solid: made(stuffs[kind],
      turned(materials[kind], mx(x), mz(z), width * scale, depth * scale, degrees * Math.PI / 180, base, base + height)),
  }
}

// A small tree in the paving of the well court.
function tree(x: number, z: number): Prop {
  const turn = choices(mx(x), mz(z)).next()
  const stem: Model = { name: 'Stem', ...spot(x, z, 2.37), yaw: 2 * Math.PI * turn, scale: 1.75 + .25 * turn }
  return { ...put('tree', x - 1.7, z - 1.7, x + 1.7, z + 1.7, 2.4, 3.4), models: [stem] }
}

// Width, depth and height of each object, a little inside its outline.
const pieces = {
  Armchair: [.76, .7, .9], Settle: [1.12, .46, .85], Stool: [.54, .46, .63], Firepot: [.54, .54, .86], Gas: [.38, .38, .62],
  Chair: [.58, .56, .85],
  Barrow: [.56, .5, 1.3], Carton: [.5, .44, .68], Trough: [.88, .38, .42], Chest: [.8, .38, .35],
  Bucket: [.52, .52, .34],
  Pot: [.44, .44, .4],
} as const

// Fill a corner that no route crosses. Turns run clockwise from facing south.
function corner(name: keyof typeof pieces, x: number, z: number, base: number, degrees = 0): Prop {
  const [w, d, height] = pieces[name]
  const heading = degrees * Math.PI / 180
  const model: Model = { name, ...spot(x, z, base), yaw: -heading, scale: name === 'Pot' ? [1.78, 1.85, 1.78] : 1 }
  return {
    kind: 'piece', solid: turned('crate', mx(x), mz(z), w, d, heading, base, base + height),
    // A stool in a corner carries a vase.
    models: name === 'Stool' ? [model, { ...model, name: 'Ginger', y: base + height, scale: .9 }] : [model],
  }
}

// Furniture that stands in one outline, by its place on the plan, the way it faces and its scale.
function furnished(outline: Prop, ...models: [name: ModelName, x: number, z: number, yaw: number, scale: Model['scale']][]): Prop {
  return { ...outline, models: models.map(([name, x, z, yaw, scale]) => ({ name, ...spot(x, z, outline.solid.bottom), yaw, scale })) }
}

// The stone bed of the old tree at the bend.
const oldTree = angled('camphor', 329, 365.4, 18, 6.4, 132, 1.6, 1.15)
export const camphor = oldTree.solid

const corners: readonly Prop[] = [
  // Rooms.
  corner('Armchair', 248, 581, upstairs, -135), corner('Pot', 246.4, 538.6, upstairs), corner('Chest', 326.2, 551.4, upstairs, 90),
  corner('Settle', 250.8, 646, upstairs, -90), corner('Armchair', 286.4, 670.2, upstairs, 135), corner('Stool', 266.4, 688.6, upstairs),
  corner('Armchair', 725.6, 400.6, 3, 90), corner('Stool', 726.6, 432.6, 3, 90), corner('Pot', 726.8, 392.4, 3),
  corner('Gas', 716.6, 355, 3),
  corner('Carton', 600.8, 616.6, attic, 6), corner('Gas', 500, 536.4, 2.4), corner('Chair', 516.8, 603.6, attic, 90),
  corner('Carton', 491.6, 648.4, attic, -8),
  // Courts and yards.
  corner('Chair', 587.8, 180.4, 2.4, -150), corner('Trough', 665, 146.6, 2.4, 45), corner('Trough', 686.4, 194.4, 2.4),
  corner('Pot', 697.6, 211.4, 2.4), corner('Pot', 563.6, 347.4, 3),
  corner('Pot', 581.6, 244.6, 3), corner('Barrow', 439.2, 663.6, 1.65, -30), corner('Firepot', 442, 709, 1.65),
  corner('Gas', 513.8, 689.6, 2.4), corner('Pot', 382, 41.8, 3),
  corner('Pot', 444.4, 41.6, 2.4), corner('Carton', 452, 59, 2.4, 10), corner('Barrow', 452, 81, 2.4, -140),
  corner('Bucket', 459, 128, 2.4), corner('Carton', 377, 480.6, 1.65, -6),
  corner('Chair', 403.4, 484, 1.65, -40), corner('Carton', 330, 95, 3, 8), corner('Barrow', 320, 96, 3, -45),
  corner('Pot', 717, 506.6, 3), corner('Pot', 721.4, 537, 3),
  corner('Bucket', 635.4, 672, 1.2), corner('Carton', 615, 571, 2.4, 5),
  // The attackers' side.
  corner('Firepot', 103, 476, 0), corner('Barrow', 95, 623, 0, 150), corner('Bucket', 121.4, 655.6, 1.05),
  corner('Trough', 189.4, 659, 1.05, 180), corner('Carton', 118.6, 575.4, 0, 12),
]

export const props: readonly Prop[] = [
  // Grading court (A).
  put('crate', 629, 478, 642, 491, 2.75, 1.5), put('crate', 595, 503, 608, 515, 2.75, 1.5),
  angled('crate', 624.5, 527.5, 13, 13, 9, 2.75, 1.5), put('crate', 596, 552, 609, 565, 2.75, 1.5),
  angled('crate', 641.5, 555, 13.5, 13.5, 7, 2.75, 2.1), vat(628, 547.4, 2.75), vat(627.6, 553.2, 2.75), vat(633, 543.6, 2.75),
  put('cart', 613, 594, 637, 611, 2.4, 1.65), put('saggars', 605, 595, 613, 606, 2.4, .95), vat(582, 571.6, 2.4),
  put('crate', 627, 432, 641, 442, 3, 1.2), put('bench', 616, 437, 626, 441, 3, .48),
  vat(687, 500, 2.75), vat(687, 507, 2.72), vat(687.4, 616.6, 2.1), vat(686.6, 624, 1.8), vat(719.4, 611.6, 1.2),

  // Well court and the road behind the kiln.
  furnished(angled('piece', 618.5, 204.5, 30, 12.6, 41, 2.4, 1.45), ['Car', 618.5, 204.5, Math.PI * (1 / 2 - 41 / 180), [1.1, 1.03, 1.07]]),
  put('crate', 627, 246, 642, 255, 2.4, 1.2),
  put('planter', 587, 222, 593, 238, 2.4, .8), put('planter', 587, 239, 592, 251, 2.4, 1.1), put('saggars', 586, 295, 601, 302, 3, 1.1),
  { ...vat(602, 322, 3), kind: 'well' }, vat(631, 332.6, 3), vat(614, 347, 3), vat(646, 347, 3),
  tree(624.7, 147.7), tree(649.7, 165.7), tree(615.7, 236.7),
  put('bench', 666, 158, 671, 174, 2.4, .5), put('planter', 693, 300, 698, 319, 2.4, .8),
  put('crate', 491, 140, 498, 155, 2.4, 1.3), put('bench', 469, 186, 490, 190.4, 2.4, .5),

  // Kiln square (B), the round kiln and the packing yard.
  put('crate', 341, 107, 359, 120, 3, 2), put('sacks', 343, 120, 351, 127, 3, .9),
  put('saggars', 395, 104, 406, 121, 3, 1.2), put('saggars', 396, 121, 407, 129, 3, 2), put('saggars', 405, 138, 415, 148, 3, 1.2),
  put('crate', 331, 185, 340, 201, 3, 2.4), put('crate', 373, 205, 383, 222, 3, 2.4),
  put('bricks', 398, 200, 415, 222, 3, 2.4), put('bricks', 406, 195.4, 415, 200, 3, 1.2), put('column', 370, 166, 376, 172, 3, 2.6),
  put('saggars', 434, 88, 443, 102, 3, 1.3), vat(432, 121, 3),
  put('crate', 479, 57, 485, 78, 2.4, 1.2), put('crate', 480, 119, 490, 127, 2.4, 1.1), vat(520.6, 92, 2.4), vat(520.6, 120, 2.4),

  // The Bend.
  oldTree, vat(374.6, 277, 2.4), vat(380.6, 282.6, 2.4), vat(385, 275, 2.4),
  angled('sacks', 385, 314.6, 14, 5.4, 129, 2.2, 1.05), put('crate', 417, 298, 423, 308, 2.4, 1.05),
  put('crate', 423, 298, 433, 308, 2.4, 1.6),

  // Wharf, wood lane and the yards on the attackers' side.
  vat(55, 500, 0), vat(55, 508, 0), put('sacks', 52, 518, 58, 529, 0, .9), vat(55.4, 546, 0), vat(55.4, 560, 0), vat(57.4, 588.6, 0),
  put('crate', 90, 480, 98, 489, 0, 1.1), put('sacks', 98, 495, 104, 504, 0, .9), put('logs', 110, 527, 115, 547, 0, 1.5),
  angled('crate', 121.4, 505.4, 9, 9, 16, 0, 1.1), put('crate', 116, 512, 122, 522, 0, 1.2), put('crate', 131, 564, 141, 573.4, 0, 1.2),
  put('crate', 175, 562, 185, 579, 1.05, 1.5), put('saggars', 160, 553, 164.6, 561, 1.05, 1.1),
  put('saggars', 121, 626, 126, 637, 1.05, 1.2),
  put('bricks', 136, 601, 142, 608, 1.05, 1), put('sacks', 151, 634, 159, 639, 1.05, .8), angled('logs', 256, 496, 11, 5.4, -18, 0, .8),
  put('rack', 160, 604, 164, 621, 1.05, 1.9), put('rack', 146, 660, 162, 664, 1.05, 1.9),

  // Mid and the back alley.
  put('planter', 382, 701, 398, 706, 2.4, .7), put('planter', 404, 701, 419, 706, 2.4, .7), vat(384.6, 683, 2.4), vat(390.4, 682.4, 2.4),
  put('bench', 385, 524 - 4, 401, 524, 1.65, .5),

  // Furniture in the west apartments: cabinets in the parlour, a commode below
  // its window, and a daybed in the rooms across the bridge.
  furnished(put('piece', 244, 549, 248, 567, upstairs, 1.9), ['Cabinet', 246.6, 552.4, Math.PI / 2, .82],
    ['Cabinet', 246.6, 558.8, Math.PI / 2, .82], ['Dresser', 246.6, 564.4, Math.PI / 2, [.84, .8, .8]]),
  furnished(put('table', 249.6, 545, 261, 555, upstairs, .78), ['Stool', 252.4, 547, .1, .94], ['Stool', 258, 553, 1.5, .94]),
  furnished(put('piece', 250, 536, 270, 539.6, upstairs, .92), ['Commode', 257, 537.7, 0, .45],
    ['Sideboard', 267.2, 537.8, 0, [.8, .78, .76]]),
  furnished(put('piece', 316, 532, 328, 536, upstairs, 1.9), ['Bookshelf', 322, 534.2, 0, [.98, .92, 1]]),
  put('bed', 279.6, 567, 298, 585, upstairs, .55),
  put('bench', 300.4, 571, 305, 585, upstairs, .5), put('planter', 349, 584, 356, 592, upstairs, .7),
  furnished(put('piece', 249, 677, 262, 691, upstairs, .55), ['Daybed', 255.4, 688.2, Math.PI, 1]),
  furnished(put('piece', 283.6, 639, 290, 651, upstairs, 2), ['Dresser', 286.6, 642, -Math.PI / 2, [.92, .82, 1]],
    ['Cabinet', 286.6, 648, -Math.PI / 2, .82]),

  // Studio, corridor and corner room in the east apartments.
  furnished(put('table', 487, 600, 497, 620, attic, .8), ['Stool', 490, 604, .2, .94], ['Stool', 490, 613, 1.7, .94]),
  furnished(put('piece', 468.4, 632, 476, 637, attic, 1.9), ['Cabinet', 472.2, 634.6, Math.PI, .86]),
  put('crate', 552, 631, 566, 635, attic, .8),
  furnished(put('piece', 598, 646, 613, 651, attic, 1.9), ['Bookshelf', 601.8, 648.6, Math.PI, [.84, .92, 1]],
    ['Bookshelf', 609.2, 648.6, Math.PI, [.84, .92, 1]]),

  // Kitchen and study.
  put('stove', 690, 353, 712, 360, 3, .9), put('table', 700, 370, 710, 382, 3, .78),
  furnished(put('piece', 667, 384, 676, 392, 3, 1.9), ['Cabinet', 671.5, 388.6, Math.PI, [1, .82, 1]]),
  furnished(put('piece', 723.4, 408, 729, 427, 3, 2.1), ['Bookshelf', 726.4, 412.7, -Math.PI / 2, [1.05, 1.02, 1.2]],
    ['Bookshelf', 726.4, 422.4, -Math.PI / 2, [1.05, 1.02, 1.2]]),
  furnished(put('piece', 702, 429.4, 720, 435, 3, 2.1), ['Bookshelf', 706.5, 432.4, Math.PI, [1, 1.02, 1.2]],
    ['Bookshelf', 715.6, 432.4, Math.PI, [1, 1.02, 1.2]]),
  furnished(put('table', 706, 407, 717, 415, 3, .78), ['Stool', 712, 413, 3.1, .94]),
  ...corners,
]

// Parts of the landmarks that stop bullets above head height: the beams of
// the gateway and the leaning trunk of the tree.
const leaning = (x: number, z: number, base: number, top: number) =>
  made('timber', turned('crate', mx(x), mz(z), .95, .85, 132 * Math.PI / 180, base, top))
export const overhead = [
  made('wood', plot('beam', 104.5, 551, 107, 576, 2.94, 5.34)),
  leaning(329.2, 365.8, 2.75, 4.6), leaning(332, 368, 4.6, 6.8),
]

// Shots pass over the sill of a shop window and hit the wall behind its wares.
// The shelves keep players out.
const houses = recesses.reduce<Solid[]>((all, hole) => all.flatMap(s => carve(s, hole)), blocks.map(b => b.solid))
const shelves = recesses.flatMap(({ x0, z0, x1, z1, bottom, top }) => [1, 2].map(k => {
  const y = bottom + (top - bottom) * k / shelfRows
  return block('crate', x0, z0, x1, z1, y - .04, y)
}))

// Whoever climbs the cases by the kiln has to duck under the eaves there.
const lowEaves: Solid = { ...plot('wall', 341, 106, 361, 109.5, 6.5, 7.2), open: true }

export const structures: readonly Solid[] = [
  ...decks, ...Object.values(rooms), ...lintels, bridgeRoof, ...Object.values(galleries), ...posts,
  ...partitions, ...rails, ...stairWalls, ...parapets, ...quay, ...bends, drainRoof, ...overhead, ...shelves, lowEaves,
]
export const solids: readonly Solid[] = [
  ...floors, ...houses, ...cutCorners, ...structures.flatMap(s => slopes.get(s) ?? s), ...stairs, ...props.flatMap(bodyOf),
]
shut(solids, [...floors, ...decks])
