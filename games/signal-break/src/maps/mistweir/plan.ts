import { block, edge, split, turned, type Outline, type Solid, type Surface } from '../geometry.ts'
import { tile, type Plot, type Vertex } from '../survey.ts'

// The survey covers 880 × 770 units, north up, with heights in metres. Eight
// units make a metre. The offsets centre the station within the 108 m that the
// light probes cover.
export const scale = 1 / 8
const west = 9
const north = -43
export const mx = (x: number) => (x - west) * scale
export const mz = (z: number) => (z - north) * scale

export function plot(surface: Surface, x0: number, z0: number, x1: number, z1: number, bottom: number, top: number) {
  return block(surface, mx(x0), mz(z0), mx(x1), mz(z1), bottom, top)
}

// The levels of the station, from the drain under B to the generator hall.
export const drain = -1.1
export const channel = 0
export const yard = 1.5
export const dock = 2.4
export const bank = 3.2
export const dormitory = 4.2
export const hall = 4.9
export const passage = 3.3
// What the drain has above it, wherever it runs below something.
export const drainCeiling = 1.2

export const floors: Solid[] = []
// The same in plan units, for the walls around them.
export const plots: Plot[] = []
export const flights: Solid[] = []
export const stairs: Solid[] = []
// Stairs that run at an angle to the grid also have smooth beds.
export const slantedBeds: Solid[] = []
// The edges of the steps, for the map in the corner.
export const treads: Outline[] = []
// What is left of each plot beside a slanted edge. Some of it is wall.
export const offcuts: Solid[] = []

// A height is a level, or a slope as a function of the place.
type Height = number | ((x: number, z: number) => number)

function lay({ x0, z0, x1, z1, corner }: ReturnType<typeof tile>[number], height: Height, bottom: number) {
  const at = typeof height === 'number' ? () => height : height
  const top = at(x0, z0)
  const s = plot('paving', x0, z0, x1, z1, bottom, top)
  s.dx = (at(x0 + 1, z0) - top) / scale
  s.dz = (at(x0, z0 + 1) - top) / scale
  plots.push({ x0, z0, x1, z1 })
  if (!corner) {
    floors.push(s)
    return s
  }
  const [open, rest] = split(s, corner)
  floors.push(open)
  offcuts.push(rest)
  return open
}

function area(height: Height, ...corners: Vertex[]) {
  return tile(corners).map(t => lay(t, height, -3))
}

// The bed of a stair at an angle, with its outline for the steps.
export interface Slope {
  outline: Outline
  count: number
}
export const slopes: Slope[] = []
function slope(height: Height, count: number, ...corners: Vertex[]) {
  slopes.push({ outline: corners.map(([x, z]) => [mx(x), mz(z)]), count })
  return area(height, ...corners)
}

function floor(x0: number, z0: number, x1: number, z1: number, height: Height, bottom = -3) {
  return lay({ x0, z0, x1, z1 }, height, bottom)
}

type Uphill = 'north' | 'south' | 'east' | 'west'
const riser = .18

// A smooth bed carries the bots' routes. Players climb the treads above it.
function flight(x0: number, z0: number, x1: number, z1: number, foot: number, head: number, uphill: Uphill, bottom = -3) {
  const rise = head - foot
  const forward = uphill === 'east' || uphill === 'south'
  const alongX = uphill === 'east' || uphill === 'west'
  const climb = (x: number, z: number) => {
    const share = alongX ? (x - x0) / (x1 - x0) : (z - z0) / (z1 - z0)
    return foot + rise * (forward ? share : 1 - share)
  }
  const bed = floor(x0, z0, x1, z1, climb, bottom)
  flights.push(bed)

  const length = alongX ? bed.x1 - bed.x0 : bed.z1 - bed.z0
  const count = Math.round(rise / riser)
  for (let i = 0; i < count; i++) {
    const near = (forward ? i : count - 1 - i) * length / count
    const far = near + length / count
    const top = foot + (i + 1) * rise / count
    const step = alongX ? block('step', bed.x0 + near, bed.z0, bed.x0 + far, bed.z1, foot - .01, top)
      : block('step', bed.x0, bed.z0 + near, bed.x1, bed.z0 + far, foot - .01, top)
    stairs.push(step)
    treads.push(edge(step))
  }
}

function line(...points: Vertex[]) {
  treads.push(points.map(([x, z]) => [mx(x), mz(z)]))
}

// One tread of a stair that runs at an angle to the grid. Walking along its
// lower edge from one end to the other, the stair climbs to the right.
function tread([ax, az]: Vertex, [bx, bz]: Vertex, depth: number, foot: number, top: number) {
  const length = Math.hypot(bx - ax, bz - az)
  const [ux, uz] = [(bx - ax) / length, (bz - az) / length]
  const x = (ax + bx - uz * depth) / 2, z = (az + bz + ux * depth) / 2
  stairs.push(turned('step', mx(x), mz(z), length * scale, depth * scale, Math.atan2(uz, ux), foot - .01, top))
}

// Repair yard (B), with the bench to the west and the slab in the middle.
area(yard, [23, 93], [98, 93], [98, 103], [13, 103])
area(yard, [13, 103], [252, 103], [252, 117], [14, 117])
area(yard, [14, 117], [107, 117], [107, 190], [17, 190])
floor(182, 117, 252, 197, yard)
floor(72, 190, 107, 197, yard)
floor(107, 117, 182, 197, yard + .12)
floor(72, 197, 252, 217, yard)
area(yard, [72, 217], [252, 217], [252, 224], [63, 224])
floor(63, 224, 252, 264, yard)
floor(133, 74, 165, 103, yard)
floor(165, 75, 252, 103, yard)

// The terrace with the van and the ramp down to the yard.
area(bank, [132, 32], [133, 32], [133, 37], [76, 37])
area(bank, [76, 37], [133, 37], [133, 74], [69, 74])
area(bank, [69, 74], [98, 74], [98, 82], [68, 82])
area(bank, [68, 82], [98, 82], [86, 93], [66, 93])
area(yard, [98, 82], [98, 93], [86, 93])
floor(98, 74, 133, 103, (_, z) => bank + (yard - bank) * (z - 74) / 29)

// Workers' dormitory. The last room is open to the terrace and the yard.
floor(133, 28, 165, 74, dormitory)
floor(165, 44, 175, 64, dormitory)
floor(175, 31, 201, 72, dormitory)
floor(201, 26, 254, 72, dormitory)
floor(254, 47, 258, 65, dormitory)
floor(258, 37, 263, 74, dormitory)
flight(263, 37, 281, 74, bank, dormitory, 'west')
floor(281, 37, 360, 74, bank)
floor(318, 74, 345, 127, bank)
floor(345, 74, 360, 105, bank)
area(bank, [318, 127], [345, 127], [345, 137], [328, 137])
floor(360, 80, 363, 101, bank)

// Under the aqueduct to the walkway. Slabs carry both over the drain.
area(yard, [252, 94], [310, 94], [314, 134], [252, 134])
area(yard, [264, 134], [314, 134], [315, 144], [264, 144])
floor(264, 144, 345, 150, yard)
floor(252, 150, 345, 190, yard)
area(yard, [252, 190], [345, 190], [345, 193], [299, 193])
floor(367, 144, 417, 193, yard)
floor(373, 193, 417, 217, yard)
floor(367, 217, 414, 236, yard)
area(yard, [373, 236], [414, 236], [429, 263], [373, 263])
area(yard, [373, 263], [429, 263], [434, 276], [373, 276])
floor(373, 276, 589, 318, yard)

// The stairwell behind the walkway leads up to an opening into the watch room.
floor(334, 217, 345, 256, yard)
floor(356, 245, 367, 256, yard, drainCeiling)
flight(334, 245, 356, 256, yard, bank, 'west', drainCeiling)
floor(315, 217, 334, 299, bank)

// Drain: down from the spillway, below the walkway and the kitchen, and up
// to the back alley.
flight(345, 291, 367, 327, drain, channel, 'south')
export const tunnel = [floor(345, 106, 363, 138, drain), floor(345, 138, 367, 283, drain)]
floor(363, 106, 393, 138, drain)
floor(345, 283, 367, 291, drain)
flight(393, 106, 494, 139, drain, bank, 'east')

// Back alley and the lobby. Steps lead down to the television room, across
// the corner of the lobby.
floor(363, 77, 462, 106, bank)
floor(462, 80, 539, 106, bank)
floor(494, 106, 539, 139, bank)
floor(466, 21, 491, 61, bank)
floor(466, 61, 470, 67, bank)
area(bank, [466, 67], [470, 67], [470, 80], [462, 80], [462, 77])
area(bank, [470, 61], [491, 61], [496, 64], [525, 80], [470, 80])
area(bank, [538, 54], [539, 54], [539, 64], [527, 64], [530, 61])
area(bank, [527, 64], [539, 64], [539, 80], [525, 80])
floor(491, 21, 538, 43, dock)
area(dock, [491, 43], [538, 43], [538, 54], [530, 61], [527, 64], [522, 61], [510, 54])
slantedBeds.push(...slope((x, z) => dock + (bank - dock) * ((z - 43) * .869 - (x - 491) * .495) / 15.6, 4,
  [491, 43], [510, 54], [522, 61], [527, 64], [525, 80], [496, 64], [491, 61]))
for (let i = 0; i < 4; i++) {
  const [x, z] = [491 - 3.9 * .495 * i, 43 + 3.9 * .869 * i]
  tread([x - 2, z - 1.14], [x + 41, z + 23.4], 3.9, dock, dock + (bank - dock) * (i + 1) / 4)
  line([x, z], [x + 36 - 1.1 * i, z + 20.5 - .63 * i])
}

// Television room and the loading platform outside it.
floor(538, 26, 545, 53, dock)
floor(545, 24, 592, 55, dock)
floor(592, 32, 596, 47, dock)
floor(596, 24, 641, 52, dock)
floor(641, 24, 655, 55, dock)
floor(655, 21, 705, 55, dock)
floor(680, 55, 696, 64, dock)
floor(661, 64, 714, 83, dock)
area(dock, [661, 83], [714, 83], [714, 90], [668, 90])
flight(714, 64, 748, 90, channel, dock, 'west')

// Revetment alley, from the attackers' stairs round to the spillway.
area(channel, [617, 64], [661, 64], [661, 68], [596, 68])
floor(596, 68, 661, 90, channel)
area(channel, [661, 83], [668, 90], [661, 90])
area(channel, [608, 90], [672, 90], [672, 121], [612, 121])
floor(672, 90, 761, 121, channel)
floor(706, 121, 739, 124, channel)
area(channel, [612, 121], [672, 121], [652, 141], [615, 141])
area(channel, [748, 64], [781, 64], [805, 71], [748, 71])
floor(748, 71, 805, 90, channel)
floor(761, 90, 805, 121, channel)
floor(805, 99, 851, 121, channel)
area(channel, [761, 121], [814, 121], [814, 141], [781, 141])
floor(814, 121, 851, 127, channel)
floor(781, 141, 814, 158, channel)
floor(792, 158, 814, 178, channel)
flight(814, 127, 851, 140, channel, .8, 'south')
floor(814, 140, 851, 146, .8)
flight(814, 146, 851, 160, .8, 1.6, 'south')
floor(814, 160, 851, 166, 1.6)
flight(814, 166, 851, 178, 1.6, dock, 'south')

floor(615, 141, 652, 147, channel)
floor(598, 147, 652, 163, channel)
floor(615, 163, 652, 176, channel)
floor(612, 176, 652, 186, channel)
const climb = (_: number, z: number) => channel + (yard - channel) * (z - 186) / 54
floor(612, 186, 652, 190, climb)
area(climb, [612, 190], [652, 190], [652, 199], [596, 199])
floor(596, 199, 652, 214, climb)
floor(599, 214, 652, 219, climb)
area(climb, [599, 219], [652, 219], [661, 226], [599, 226])
floor(599, 226, 676, 240, climb)
// A stoop in front of a locked door.
floor(596, 176, 612, 190, 1.2)
area(1.2, [596, 190], [612, 190], [596, 199])

// Forecourt of the sluice gates and the spillway below it.
floor(599, 240, 676, 256, yard)
area(yard, [599, 256], [676, 256], [676, 276], [562, 276])
floor(589, 276, 676, 404, yard)
floor(485, 376, 589, 404, yard)
flight(509, 318, 589, 376, channel, yard, 'east')
floor(341, 327, 509, 376, channel)
floor(367, 318, 509, 327, channel)
floor(341, 283, 345, 327, channel)
floor(367, 291, 373, 318, channel)

// Cable gallery, sunk between two ledges, and the relay hall behind it.
floor(415, 376, 443, 384, channel)
flight(415, 384, 443, 408, channel, .72, 'south')
floor(415, 408, 443, 450, (_, z) => .72 + (yard - .72) * (z - 408) / 42)
floor(396, 382, 415, 430, yard)
floor(404, 430, 415, 443, yard)
floor(396, 443, 415, 468, yard)
floor(443, 384, 449, 409, yard)
floor(443, 409, 461, 468, yard)
floor(415, 450, 443, 475, yard)
floor(299, 462, 331, 475, yard)
floor(299, 475, 365, 487, yard)
floor(380, 475, 467, 487, yard)
floor(299, 487, 456, 515, yard)
floor(299, 515, 318, 528, yard)
floor(331, 515, 456, 528, yard)

// Watch room above the spillway, with a side room open to the lane.
floor(304, 456, 326, 462, yard)
floor(291, 420, 338, 456, yard)
floor(261, 420, 288, 456, yard)
floor(261, 381, 288, 420, yard)
floor(288, 399, 305, 420, yard)
floor(305, 381, 338, 420, yard)
floor(318, 369, 338, 381, yard)
floor(305, 299, 338, 369, yard)
floor(338, 319, 341, 356, yard)

// Canteen and the lane from it down to the defenders' tunnel.
floor(73, 264, 97, 303, yard)
floor(162, 264, 177, 268, yard)
area(yard, [130, 268], [181, 268], [183, 286], [130, 286])
area(yard, [130, 286], [183, 286], [196, 309], [130, 309])
floor(73, 303, 130, 346, yard)
floor(130, 309, 247, 346, yard)
floor(73, 346, 133, 356, yard)
floor(158, 346, 247, 356, yard)
floor(222, 356, 245, 363, yard)
floor(209, 363, 268, 381, yard)
const lane = (_: number, z: number) => channel + (yard - channel) * (465 - z) / 84
floor(209, 381, 261, 456, lane)
area(lane, [209, 456], [261, 456], [258, 465], [209, 465])
area(channel, [209, 465], [258, 465], [256, 471], [209, 471])
floor(209, 471, 256, 525, channel)
floor(209, 525, 280, 549, channel)
floor(209, 549, 265, 553, channel)
area(channel, [209, 553], [265, 553], [265, 569], [195, 569])
floor(142, 569, 265, 596, channel)
floor(142, 596, 268, 631, channel)
area(channel, [201, 631], [268, 631], [268, 639], [205, 639])
area(channel, [205, 639], [268, 639], [282, 646], [209, 646])
area(channel, [209, 646], [282, 646], [282, 661], [216, 661])
area(channel, [216, 661], [277, 661], [277, 667], [219, 667])

// The great stair, up to the guard post. Its edges lean with the hillside.
area(channel, [219, 667], [281, 667], [268, 710], [241, 710])
area(channel, [255, 710], [268, 710], [267, 714], [258, 714])
area(channel, [258, 714], [267, 714], [266, 717])
slantedBeds.push(...slope((x, z) => channel + (dock - channel) * (x - 281 + .3 * (z - 667)) / 66, 12,
  [281, 667], [347, 667], [334, 710], [333, 714], [332, 717], [326, 737], [266, 717], [267, 714], [268, 710]))
for (let i = 0; i < 12; i++) {
  const foot = 717 + 5 / 3 * i
  const x = (z: number) => 281 + 5.5 * i - .3 * (z - 667)
  tread([x(foot + 3), foot + 3], [x(665), 665], 5.27, channel, channel + (dock - channel) * (i + 1) / 12)
  line([x(foot), foot], [x(667), 667])
}
floor(347, 667, 361, 672, dock)
area(dock, [347, 667], [347, 710], [334, 710])
area(dock, [334, 710], [347, 710], [347, 714], [333, 714])
area(dock, [333, 714], [347, 714], [347, 717], [332, 717])
area(dock, [332, 717], [347, 717], [347, 737], [326, 737])
area(dock, [326, 737], [384, 737], [384, 755])
area(dock, [347, 672], [371, 672], [387, 705], [347, 705])
area(dock, [347, 705], [387, 705], [391, 713], [347, 713])
area(dock, [347, 713], [391, 713], [399, 729], [347, 729])
area(dock, [347, 729], [423, 729], [407, 737], [347, 737])
area(dock, [384, 737], [407, 737], [401, 740], [384, 740])
area(dock, [384, 740], [392, 740], [384, 744])

// Switchyard (A). Its floor lies turned against the grid, four steps below
// the terraces around it.
area(yard, [381, 528], [456, 528], [456, 538], [401, 538])
floor(401, 538, 456, 549, yard)
floor(394, 556, 401, 643, yard)
floor(401, 549, 440, 654, yard)
floor(401, 654, 407, 662, yard)
area(yard, [440, 549], [461, 549], [478, 584], [495, 619], [512, 654], [440, 654])
area(yard, [407, 654], [512, 654], [496, 662], [457, 681], [424, 697], [418, 700], [407, 705])
area(yard, [391, 672], [407, 672], [407, 705])
area(yard, [401, 662], [407, 662], [407, 672], [385, 672])

// The three sides of the steps meet at the corners, where the higher counts.
export const rim = {
  depth: 18, count: 4, cos: .8995, sin: .4369,
  // The foot of the steps, from the north end of the east side round to the west.
  foot: [[461, 549], [512, 654], [407, 705], [391, 672]] as const satisfies readonly Vertex[],
}
const beside = (distance: (x: number, z: number) => number): Height => (x, z) => yard + (dock - yard) * distance(x, z) / rim.depth
slantedBeds.push(...area(beside((x, z) => (x - 512) * rim.cos - (z - 654) * rim.sin),
  [461, 549], [481, 549], [498, 584], [515, 619], [532, 654], [536, 662], [520, 671], [516, 662], [512, 654], [495, 619], [478, 584]))
slantedBeds.push(...area(beside((x, z) => (x - 407) * rim.sin + (z - 705) * rim.cos),
  [528, 646], [536, 662], [497, 681], [464, 697], [458, 700], [448, 705], [432, 713], [416, 721], [399, 729], [391, 713], [407, 705],
  [418, 700], [424, 697], [457, 681], [496, 662]))
slantedBeds.push(...area(beside((x, z) => (407 - x) * rim.cos - (705 - z) * rim.sin),
  [371, 672], [391, 672], [407, 705], [415, 721], [399, 729], [395, 721], [391, 713], [387, 705]))
for (let i = 0; i < rim.count; i++) {
  const out = rim.depth * i / rim.count, depth = rim.depth / rim.count
  const top = yard + (dock - yard) * (i + 1) / rim.count
  const [x, z] = [out * rim.cos, out * rim.sin]
  tread([520 + x, 670 - z], [461 + x, 549 - z], depth, yard, top)
  tread([391 + z, 713 + x], [528 + z, 646 + x], depth, yard, top)
  tread([389 - x, 668 + z], [415 - x, 721 + z], depth, yard, top)
  line([461 + out / rim.cos, 549], [512 + x + z, 654 + x - z], [407 + z - x, 705 + x + z], [391 - out / rim.cos, 672])
}

area(dock, [481, 549], [556, 549], [556, 584], [498, 584])
area(dock, [498, 584], [556, 584], [556, 619], [515, 619])
area(dock, [515, 619], [556, 619], [556, 654], [532, 654])
area(dock, [532, 654], [556, 654], [556, 660], [535, 660])
area(dock, [535, 660], [546, 660], [546, 662], [536, 662])
area(dock, [536, 662], [546, 662], [546, 681], [497, 681])
area(dock, [497, 681], [546, 681], [546, 697], [464, 697])
area(dock, [464, 697], [477, 697], [474, 700], [458, 700])
area(dock, [458, 700], [474, 700], [469, 705], [448, 705])
area(dock, [448, 705], [469, 705], [467, 707], [444, 707])
area(dock, [444, 707], [467, 707], [455, 713], [432, 713])
area(dock, [432, 713], [455, 713], [439, 721], [416, 721])
area(dock, [416, 721], [439, 721], [423, 729], [399, 729])
area(dock, [483, 697], [546, 697], [546, 706], [488, 706])

// Stairs from the relay hall to a perch beside A, the spares yard and the
// floor below the lifting platform.
flight(456, 487, 467, 520, yard, bank, 'south')
floor(456, 520, 487, 549, bank)
floor(489, 516, 513, 520, dock)
floor(531, 499, 666, 520, dock)
floor(487, 520, 627, 541, dock)
floor(487, 541, 607, 549, dock)
floor(556, 549, 607, 568, dock)
floor(556, 568, 579, 601, dock)
floor(556, 601, 600, 641, dock)
floor(556, 641, 590, 660, dock)

// The ramp to A and the alley below the penstock.
floor(621, 541, 627, 568, dock)
flight(627, 520, 666, 568, channel, dock, 'west')
floor(666, 526, 678, 568, channel)
floor(678, 498, 724, 568, channel)
floor(683, 457, 724, 498, channel)
floor(683, 437, 806, 457, channel)
floor(806, 437, 828, 454, channel)
floor(709, 418, 828, 437, channel)
area(channel, [790, 411], [828, 411], [828, 418], [783, 418])
floor(790, 297, 828, 411, (_, z) => dock + (channel - dock) * (z - 297) / 114)
flight(806, 454, 828, 466, channel, .9, 'south')
floor(806, 466, 828, 472, .9)
// The ledge that carries the penstock.
floor(724, 457, 738, 568, bank)
floor(738, 457, 806, 472, bank)

// Unloading dock at the foot of the dam, where the attackers start.
floor(787, 178, 851, 190, dock)
floor(787, 190, 865, 266, dock)
floor(785, 251, 787, 266, dock)
floor(790, 266, 865, 297, dock)
floor(865, 226, 871, 253, dock)
floor(828, 297, 856, 518, dock)
floor(856, 297, 860, 303, dock)
floor(856, 352, 860, 374, dock)
floor(856, 424, 860, 470, dock)
floor(752, 492, 828, 518, dock)

// Passage and stairs up to the generator hall, and the wing that leads from
// it to the lifting platform above A.
floor(752, 518, 778, 521, dock)
flight(752, 521, 778, 547, dock, passage, 'south')
floor(752, 547, 778, 571, passage)
floor(752, 571, 786, 611, passage)
floor(786, 571, 792, 603, passage)
floor(738, 611, 786, 616, passage)
flight(738, 616, 786, 650, passage, hall, 'south')
floor(786, 609, 792, 650, hall)
floor(738, 650, 786, 651, hall)
floor(621, 611, 738, 651, hall)
// Three generators stand on the squares that are left open here.
floor(621, 651, 646, 665, hall)
floor(658, 651, 684, 665, hall)
floor(697, 651, 722, 665, hall)
floor(735, 651, 785, 665, hall)
floor(621, 665, 791, 702, hall)
floor(660, 702, 718, 706, hall)
floor(657, 607, 684, 611, hall)
floor(695, 607, 721, 611, hall)
floor(567, 677, 621, 702, hall)
floor(567, 660, 590, 677, hall)
