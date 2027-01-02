import { block, split, type Corner, type Solid, type Surface } from '../geometry.ts'
import type { Plot } from '../survey.ts'

// The survey is a 768 × 768 plan, north up. The road along the lake is 64 plan
// units across; retain its 9 m width on BOTH axes. Heights are metres.
export const planSize = 768
export const scale = 9 / 64
export const m = (length: number) => length * scale

export function plot(surface: Surface, x0: number, z0: number, x1: number, z1: number, bottom: number, top: number) {
  return block(surface, m(x0), m(z0), m(x1), m(z1), bottom, top)
}

export const streets: Solid[] = []
// What lies beside a slanted edge: more of a house, or a low wall at the lake.
export const offcuts: Solid[] = []

function street(x0: number, z0: number, x1: number, z1: number, height: number, riseX = 0, riseZ = 0) {
  const road = plot('paving', x0, z0, x1, z1, -3, height)
  road.dx = riseX / m(x1 - x0)
  road.dz = riseZ / m(z1 - z0)
  streets.push(road)
  return road
}

// Name the right-angle corner on the road side. Its complement is a real
// wall, not a staircase of narrow blocks or a map-only cutout. Houses get
// their height from their lot.
function bend(corner: Corner, x0: number, z0: number, x1: number, z1: number, height: number, roof = 10.5) {
  const [road, wall] = split(plot('paving', x0, z0, x1, z1, -3, height), corner)
  streets.push(road)
  offcuts.push({ ...wall, surface: roof < 6 ? 'wall' : 'building', top: roof })
}

// The attackers start on a road that falls from the goods platform in the west
// to the yard of the engine shed in the east. Where it bends, and the height of
// its pavements there.
export const brow = 4.2
// The floor of the inspection pit, the lowest ground of all.
export const pit = -1.35
const bends = [[0, brow], [260, brow], [290, 3.98], [415, 2], [447, 1.8], [planSize, 1.8]] as const

export function pavementAt(x: number) {
  const i = Math.max(1, bends.findIndex(([end]) => x <= end)), [[x0, y0], [x1, y1]] = [bends[i - 1]!, bends[i]!]
  return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
}

// The carriageway lies a kerb lower, until both come out level with the yard.
export function roadAt(x: number) {
  return pavementAt(x) - .12 * Math.min(1, Math.max(0, (447 - x) / 32))
}

function downhill(height: (x: number) => number, x0: number, z0: number, x1: number, z1: number) {
  return bends.slice(1).flatMap(([end], i) => {
    const [from, to] = [Math.max(x0, bends[i]![0]), Math.min(x1, end)]
    return from < to ? [street(from, z0, to, z1, height(from), height(to) - height(from))] : []
  })
}

export const carriageway = downhill(roadAt, 41, 670, 501, 722)
export const kerbstones = [...downhill(pavementAt, 41, 669, 501, 670), ...downhill(pavementAt, 41, 722, 501, 723)]
export const pavements = ([
  [41, 659, 501, 669], [41, 723, 501, 725], [41, 725, 455, 731], [112, 731, 249, 737], [249, 731, 364, 734], [364, 731, 455, 753],
  [260, 658, 333, 659], [488, 657, 501, 659],
] as const).flatMap(([x0, z0, x1, z1]) => downhill(pavementAt, x0, z0, x1, z1))

// The goods platform. Only the ramp and the stairs beside it lead down into the
// coal yard, but one can jump off its edge.
street(224, 576, 260, 593, brow)
street(119, 567, 184, 593, brow)
bend('SW', 184, 582, 195, 593, brow)
street(119, 593, 260, 659, brow)
street(66, 567, 98, 635, 1.65, 0, brow - 1.65)
street(98, 567, 116, 635, 1.65, 0, brow - 1.65)
street(116, 567, 119, 635, 1.65)
street(66, 635, 119, 659, brow)
bend('SE', 41, 635, 66, 659, brow, brow + 1.22)

// The east wall of the yard and the west wall of top mid are separate.
street(93, 430, 185, 445, 1.65)
street(69, 445, 202, 463, 1.65)
street(69, 463, 202, 520, 1.65)
bend('SW', 202, 463, 211, 520, 1.65)
street(69, 520, 211, 533, 1.65)
street(71, 533, 211, 547, 1.65)
street(71, 547, 184, 567, 1.65)
bend('NW', 184, 547, 193, 559, 1.65)

// The luggage hall, its rounded return and the stairs down into the subway.
street(126, 389, 152, 430, 1.65)
street(104, 378, 160, 389, 1.65)
street(99, 309, 140, 310, 1.65)
street(48, 310, 140, 378, 1.65)
street(140, 331, 224, 378, 1.65)
street(71, 247, 97, 310, 1.65)
street(224, 329, 249, 350, 0, 0, 1.65)
street(224, 350, 244, 365, 1.65)
bend('NW', 244, 350, 249, 365, 1.65)
street(224, 365, 235, 372, 1.65)
bend('NW', 235, 365, 244, 372, 1.65)
bend('NW', 224, 372, 235, 378, 1.65)
street(212, 287, 329, 329, 0)
street(329, 297, 334, 320, 0)

// B, including the back platform, angled recess, window and double doors.
street(57, 11, 103, 58, 1.65)
street(57, 58, 164, 75, 1.65)
bend('SW', 164, 58, 193, 75, 1.65)
street(57, 75, 195, 136, 1.65)
street(49, 136, 195, 158, 1.65)
street(45, 158, 195, 199, 1.65)
street(49, 199, 190, 228, 1.65)
street(49, 228, 126, 247, 1.65)
street(126, 228, 158, 263, 1.65)
bend('NW', 158, 228, 190, 263, 1.65)
street(126, 263, 150, 280, 1.65)
bend('NW', 150, 263, 158, 280, 1.65)
export const bWindowPlot = [195, 91, 199, 105] as const
street(...bWindowPlot, 1.65)
street(195, 160, 199, 192, 1.65)
street(199, 86, 243, 199, 1.65)
street(209, 199, 246, 204, 1.65)
street(243, 111, 319, 199, 1.65, -1.65)
street(272, 199, 296, 204, 1.65 * 47 / 76, -1.65 * 24 / 76)
street(319, 111, 368, 215, 0)

// The gates of the signal bridge and the way under the footbridge. That has its
// own floor in layout.ts; filling its rectangle here would seal the underpass.
street(368, 157, 428, 204, 0)
street(368, 204, 421, 215, 0)
bend('SE', 415, 144, 428, 157, 0)
street(428, 113, 462, 204, 0)
bend('NW', 421, 204, 440, 215, 0)
street(462, 117, 510, 196, 0)
street(510, 139, 597, 156, 0)
street(597, 139, 636, 156, 3.6)
street(510, 156, 636, 204, 0)
street(572, 204, 631, 210, 0)
street(319, 215, 368, 272, 0)
street(368, 244, 379, 259, 0)
street(333, 272, 368, 288, 0)
street(333, 288, 380, 297, 0)
street(334, 297, 380, 320, 0)
for (const [west, from, to] of [[334, 320, 358], [328, 358, 404], [333, 404, 420]] as const) {
  street(west, from, 380, to, 1.8 * (from - 320) / 100, 0, 1.8 * (to - from) / 100)
}
street(333, 420, 401, 426, 1.8)

// The side platform, its short stairs and the two approaches to platform A.
street(380, 326, 401, 420, 1.8)
bend('NW', 401, 326, 411, 336, 1.8)
street(380, 288, 471, 326, 1.8)
street(397, 277, 435, 288, 1.8)
street(471, 288, 510, 323, 1.8)
street(463, 274, 510, 288, 1.8)
street(463, 252, 510, 274, 3.6, 0, -1.8)
street(462, 225, 510, 252, 3.6)
street(469, 196, 510, 225, 3.6)
street(469, 76, 510, 117, 3.6)
street(463, 76, 469, 89, 3.6)
street(510, 76, 636, 139, 3.6)
street(592, 25, 695, 76, 3.6)
street(636, 76, 700, 103, 3.6)
street(636, 103, 700, 184, 3.6, 0, -3.6)
street(636, 184, 700, 210, 0)
street(631, 204, 636, 210, 0)

// The embankment widens at the parked vans and above the inspection pit.
street(700, 160, 727, 197, 0)
street(727, 171, 729, 197, 0)
street(700, 197, 730, 210, 0)
street(631, 210, 730, 240, 0)
street(631, 240, 716, 245, 0)
street(628, 245, 716, 248, 0)
street(628, 248, 697, 290, 0)
bend('NW', 697, 248, 707, 268, 0, 1.22)
street(631, 290, 697, 312, 0)
street(631, 312, 695, 342, 0)
street(544, 342, 695, 351, 0)
bend('SE', 504, 342, 544, 351, 0)
street(504, 351, 695, 374, 0)
bend('SW', 695, 371, 727, 374, 0, 1.22)
street(504, 374, 727, 419, 0)
street(583, 419, 634, 446, 0)
street(559, 419, 573, 421, 0)
street(573, 419, 583, 422, 0)
bend('NE', 573, 422, 583, 432, 0)
street(580, 446, 634, 519, 0)
street(634, 419, 635, 498, 0)
street(635, 419, 693, 480, 0, 0, pit)
street(635, 480, 693, 525, pit)
street(693, 419, 727, 436, 0, 0, .72)
street(693, 436, 727, 498, .72)
street(694, 498, 727, 503, .72)

// Both gates of the engine shed are offset from the road that leads to them.
street(516, 419, 546, 427, 0)
street(508, 427, 554, 449, 0)
street(508, 449, 554, 498, 0, 0, 1.8)
street(516, 498, 546, 506, 1.8)
street(311, 426, 401, 462, 1.8)
street(294, 462, 401, 468, 1.8)
bend('SW', 401, 458, 411, 468, 1.8)
street(304, 468, 504, 503, 1.8)
street(304, 503, 358, 520, 1.8)
bend('NE', 294, 468, 304, 520, 1.8)
bend('NW', 358, 503, 368, 513, 1.8)
street(441, 503, 502, 506, 1.8)
bend('NE', 432, 503, 441, 512, 1.8)
street(441, 506, 553, 579, 1.8)
street(441, 579, 554, 592, 1.8)
street(436, 592, 555, 617, 1.8)
street(512, 617, 556, 623, 1.8)
street(436, 617, 488, 630, 1.8)
bend('SE', 426, 620, 436, 630, 1.8)
street(333, 520, 358, 582, 1.8)
street(333, 582, 361, 625, 1.8)
bend('SW', 361, 616, 370, 625, 1.8)
street(333, 625, 412, 630, 1.8)
street(333, 630, 488, 659, 1.8)

export const waterline = -1.15
// The lake reaches into the plan north and east of the platform. A low wall
// there would be a walkable roof for anyone who jumps onto the parapet.
export const lake: readonly Plot[] = [{ x0: 592, z0: 0, x1: 695, z1: 25 }, { x0: 695, z0: 25, x1: planSize, z1: 76 }]

// Raised beds along the shore and the kerbs of the inspection pit. Those beside
// the road go down with it in steps, and nobody can jump onto them.
export const bedAt = (x: number) => pavementAt([408, 364, 332, 300, 0].find(from => x >= from)!) + 1.22
export const banks = [
  ...([[707, 248, 768, 268], [697, 268, 768, 312], [695, 312, 768, 371], [727, 371, 768, 503]] as const)
    .map(([x0, z0, x1, z1]) => plot('wall', x0, z0, x1, z1, -3, 1.22)),
  ...([
    [41, 731, 112, 768], [112, 737, 249, 768], [249, 734, 300, 768], [300, 734, 332, 768], [332, 734, 364, 768],
    [364, 753, 408, 768], [408, 753, 455, 768],
  ] as const).map(([x0, z0, x1, z1]) => plot('wall', x0, z0, x1, z1, -3, bedAt(x0))),
]
export const kerbs = [plot('wall', 634, 498, 635, 519, -3, .28), plot('wall', 693, 498, 694, 503, -3, .88)]

// Everything on the plan that no house may fill.
export const taken: readonly Plot[] = [...lake, ...[...streets, ...banks, ...kerbs].map(({ x0, z0, x1, z1 }) => ({
  x0: Math.round(x0 / scale), z0: Math.round(z0 / scale), x1: Math.round(x1 / scale), z1: Math.round(z1 / scale),
}))]
