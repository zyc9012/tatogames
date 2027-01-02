import { block, split, type Corner, type Solid, type Surface } from '../geometry.ts'

// The survey is a 768 × 768 plan, north up, with heights in metres. Five
// metres span 32 plan units, as at Emberhalt once both plans are to scale.
// The offset centres the town within the 108 m that the light probes cover
// and puts a navigation row down the middle of the narrow drain.
export const planSize = 768
export const scale = 5 / 32
const west = 43
const north = 32
export const mx = (x: number) => (x - west) * scale
export const mz = (z: number) => (z - north) * scale

export function plot(surface: Surface, x0: number, z0: number, x1: number, z1: number, bottom: number, top: number) {
  return block(surface, mx(x0), mz(z0), mx(x1), mz(z1), bottom, top)
}

// Storeys above the street. The bridge clears the alley below it.
export const upstairs = 4.2
export const attic = 5.1

export const floors: Solid[] = []
export const flights: Solid[] = []
export const stairs: Solid[] = []
const edges: Solid[] = []

// Height is measured at the north-west corner and rises east and south.
function floor(x0: number, z0: number, x1: number, z1: number, height: number, riseX = 0, riseZ = 0) {
  const s = plot('paving', x0, z0, x1, z1, -3, height)
  s.dx = riseX / (s.x1 - s.x0)
  s.dz = riseZ / (s.z1 - s.z0)
  floors.push(s)
  return s
}

// Name the right-angle corner on the open side. Its complement is a wall.
function bend(corner: Corner, x0: number, z0: number, x1: number, z1: number, height: number, riseZ = 0, top = 8) {
  const whole = plot('paving', x0, z0, x1, z1, -3, height)
  whole.dz = riseZ / (whole.z1 - whole.z0)
  const [open, wall] = split(whole, corner)
  floors.push(open)
  edges.push({ ...wall, surface: 'building', top, dz: 0 })
}

type Uphill = 'north' | 'south' | 'east' | 'west'

// A smooth bed carries the bots' routes. Players climb the treads above it.
// Leave a level landing where a flight meets a slab: slabs count as edges.
function flight(x0: number, z0: number, x1: number, z1: number, foot: number, head: number, uphill: Uphill) {
  const rise = head - foot
  const forward = uphill === 'east' || uphill === 'south'
  const alongX = uphill === 'east' || uphill === 'west'
  const bed = floor(x0, z0, x1, z1, forward ? foot : head, alongX ? (forward ? rise : -rise) : 0,
    alongX ? 0 : forward ? rise : -rise)
  flights.push(bed)

  const length = alongX ? bed.x1 - bed.x0 : bed.z1 - bed.z0
  const count = Math.round(rise / .17)
  for (let i = 0; i < count; i++) {
    const near = (forward ? i : count - 1 - i) * length / count
    const far = near + length / count
    const top = foot + (i + 1) * rise / count
    stairs.push(alongX ? block('step', bed.x0 + near, bed.z0, bed.x0 + far, bed.z1, foot - .01, top)
      : block('step', bed.x0, bed.z0 + near, bed.x1, bed.z0 + far, foot - .01, top))
  }
  return bed
}

// Clay wharf: the attack spawn, with one way north-east and one south-east.
bend('SE', 61, 465, 80, 479, 0)
bend('SW', 80, 465, 106, 473, 0)
floor(80, 473, 106, 479, 0)
floor(61, 479, 98, 489, 0)
floor(52, 489, 106, 531, 0)
floor(55, 531, 98, 541, 0)
floor(52, 541, 106, 585, 0)
floor(55, 585, 98, 591, 0)
floor(55, 591, 71, 611, 0)
floor(76, 591, 98, 597, 0)
floor(74, 597, 98, 626, 0)
flight(98, 601, 118, 623, 0, 1.05, 'east')

// Wood lane, bending twice between the wharf and the lower yard.
floor(106, 554, 143, 573, 0)
floor(115, 573, 143, 578, 0)
floor(115, 547, 143, 554, 0)
floor(110, 527, 143, 547, 0)
floor(116, 501, 143, 527, 0)
floor(120, 498, 143, 501, 0)
floor(143, 500, 186, 523, 0)

// Lower yard. Two sets of steps climb to the yard behind the houses and
// one to the landing below the west apartments.
floor(186, 468, 256, 500, 0)
bend('NW', 256, 478, 266, 529, 0)
floor(256, 468, 266, 478, 0)
floor(186, 500, 210, 529, 0)
floor(210, 500, 222, 517, 0)
floor(250, 450, 266, 468, 0)
floor(242, 457, 250, 468, 0)
floor(230, 450, 250, 457, .9)
flight(230, 457, 242, 468, 0, .9, 'north')
flight(222, 500, 241, 514, 0, 1.05, 'east')
flight(210, 517, 222, 529, 0, 1.05, 'south')
flight(186, 529, 210, 552, 0, 1.05, 'south')
floor(241, 500, 257, 529, 1.05)
floor(222, 514, 241, 529, 1.05)
flight(226, 529, 241, 571, 1.05, upstairs, 'south')

// Saggar yard and the arcade beside it.
floor(210, 529, 220, 552, 1.05)
floor(186, 552, 220, 585, 1.05)
floor(160, 553, 180, 558, 1.05)
floor(160, 558, 186, 585, 1.05)
floor(160, 585, 180, 597, 1.05)
floor(185, 585, 220, 587, 1.05)
floor(185, 587, 221, 597, 1.05)
floor(160, 597, 221, 624, 1.05)
floor(160, 624, 180, 638, 1.05)
floor(185, 624, 221, 638, 1.05)
floor(151, 634, 160, 638, 1.05)
floor(118, 601, 121, 623, 1.05)
floor(121, 596, 137, 601, 1.05)
floor(121, 601, 145, 638, 1.05)
floor(118, 638, 221, 656, 1.05)
floor(118, 656, 212, 659, 1.05)
floor(145, 659, 192, 663, 1.05)
floor(145, 663, 187, 667, 1.05)
floor(160, 667, 179, 670, 1.05)

// Ramp from the lower yard to the crossroads, and lower mid.
floor(266, 450, 322, 478, 0, 1.2)
floor(322, 450, 348, 478, 1.2)
floor(328, 420, 348, 450, 1.2)
floor(322, 478, 343, 529, 1.2)
floor(343, 478, 347, 488, 1.2)
floor(343, 488, 354, 529, 1.2, .45)
floor(354, 488, 358, 529, 1.65)

// The Bend climbs to the defenders' lane between two walls that are not
// parallel. Each course is a road with a triangle on either side.
floor(328, 406, 348, 420, 1.36, 0, -.16)
floor(328, 392, 366, 406, 1.51, 0, -.15)
floor(307, 377, 366, 392, 1.67, 0, -.16)
floor(307, 372, 356, 377, 1.72, 0, -.05)
bend('SW', 356, 372, 366, 377, 1.72, -.05)
bend('SE', 323, 341, 339, 372, 2.06, -.34)
floor(339, 341, 356, 372, 2.06, 0, -.34)
bend('NW', 366, 341, 376, 351, 2.06, -.11)
floor(356, 341, 366, 351, 2.06, 0, -.11)
bend('NW', 356, 351, 366, 372, 1.95, -.23)
bend('SE', 339, 310, 354, 341, 2.4, -.34)
floor(354, 310, 376, 341, 2.4, 0, -.34)
bend('NW', 376, 310, 397, 341, 2.4, -.34)
bend('SE', 354, 296, 361, 310, 2.4)
floor(361, 296, 397, 310, 2.4)
bend('SE', 361, 265, 377, 296, 2.4)
floor(377, 265, 421, 296, 2.4)
floor(397, 296, 455, 308, 2.4)

// Defenders' lane, from the sandbags to the road behind the kiln.
floor(421, 251, 466, 296, 2.4)
floor(455, 296, 481, 310, 2.4)
floor(466, 295, 472, 296, 2.4)
floor(421, 191, 456, 251, 2.4)
bend('SW', 431, 137, 445, 142, 2.4)
floor(421, 137, 431, 142, 2.4)
floor(425, 142, 445, 191, 2.4)
floor(421, 142, 425, 167, 2.4)
floor(445, 164, 491, 191, 2.4)
floor(491, 132, 527, 190, 2.4)
floor(527, 132, 543, 177, 2.4)
floor(543, 147, 548, 177, 2.4)
floor(548, 135, 570, 177, 2.4)
floor(570, 142, 584, 177, 2.4)

// B: the kiln square. Its floor is three risers above the lane.
floor(317, 93, 334, 107, 3)
floor(317, 107, 406, 222, 3)
floor(338, 106, 379, 107, 3)
floor(406, 137, 421, 167, 3)
floor(406, 167, 409, 195, 3)
floor(409, 167, 425, 195, 3, -.6)
floor(406, 195, 421, 222, 3)
floor(406, 117, 409, 130, 3)
floor(409, 121, 412, 128, 3)
bend('SE', 411, 131, 417, 137, 3)
bend('SW', 417, 131, 428, 137, 3)

// Back garden, the steps down to the packing yard and the yard itself.
floor(379, 39, 406, 107, 3)
floor(406, 84, 409, 95, 3)
floor(409, 86, 412, 91, 3)
floor(406, 78, 409, 80, 3)
bend('NE', 411, 78, 417, 84, 3)
bend('NW', 417, 78, 428, 84, 3)
floor(406, 39, 418, 78, 3)
flight(418, 58, 428, 78, 2.4, 3, 'west')
floor(418, 39, 447, 58, 2.4)
floor(428, 58, 447, 73, 2.4)
floor(428, 73, 436, 77, 2.4)
floor(447, 63, 449, 73, 2.4)
floor(449, 56, 485, 84, 2.4)
floor(455, 84, 480, 88, 2.4)
floor(456, 88, 524, 127, 2.4)
floor(456, 127, 479, 131, 2.4)
floor(496, 127, 514, 132, 2.4)

// Inside the round kiln, up four risers from the packing yard.
bend('SE', 421, 88, 429, 92, 3)
bend('SE', 416, 92, 421, 101, 3)
floor(421, 92, 429, 121, 3)
floor(416, 101, 421, 114, 3)
bend('NE', 416, 114, 421, 121, 3)
bend('NE', 421, 121, 429, 126, 3)
floor(429, 88, 443, 126, 3)
flight(443, 88, 456, 126, 2.4, 3, 'west')

// Well court. The defenders start on its east side.
floor(584, 142, 631, 184, 2.4)
floor(580, 135, 631, 142, 2.4)
bend('SW', 631, 135, 648, 153, 2.4)
floor(631, 153, 671, 184, 2.4)
bend('SE', 650, 144, 657, 153, 2.4)
floor(657, 144, 668, 153, 2.4)
floor(671, 160, 673, 184, 2.4)
flight(584, 184, 592, 213, 2.4, 3, 'west')
floor(592, 184, 673, 213, 2.4)
bend('SW', 673, 184, 689, 191, 2.4)
floor(673, 191, 689, 213, 2.4)
floor(689, 209, 700, 213, 2.4)
floor(584, 213, 654, 255, 2.4)
floor(654, 213, 708, 295, 2.4)
floor(708, 214, 712, 265, 2.4)
bend('NW', 708, 265, 712, 295, 2.4)
flight(620, 295, 629, 328, 2.4, 3, 'west')
floor(629, 295, 698, 319, 2.4)
bend('NW', 698, 295, 708, 319, 2.4)
flight(629, 319, 698, 328, 2.4, 3, 'south')
floor(620, 328, 695, 340, 3)
floor(620, 340, 692, 351, 3)
floor(561, 295, 620, 350, 3)

// High walk along the west side of the court.
floor(565, 177, 578, 184, 3)
floor(561, 184, 584, 247, 3)
floor(561, 247, 579, 295, 3)

// Arch, kitchen and study.
floor(587, 350, 608, 401, 3)
floor(672, 351, 682, 353, 3)
floor(667, 353, 719, 392, 3)
floor(719, 390, 729, 396, 3)
floor(699, 392, 719, 396, 3)
floor(695, 396, 729, 435, 3)
floor(690, 412, 695, 430, 3)

// A: the long walk, the slope down its west end and the grading court.
floor(510, 401, 527, 413, 3)
floor(527, 401, 608, 439, 3)
floor(608, 400, 690, 439, 3)
floor(527, 439, 550, 448, 3)
floor(614, 439, 651, 442, 3)
floor(651, 439, 690, 456, 3)
floor(690, 440, 704, 455, 3)
floor(527, 448, 550, 499, 3, 0, -.6)
floor(550, 448, 554, 471, 3, 0, -.27)
floor(550, 479, 554, 499, 2.635, 0, -.235)
floor(513, 464, 527, 479, 2.812, 0, -.177)
floor(518, 479, 527, 499, 2.635, 0, -.235)
floor(651, 456, 690, 548, 3, 0, -.6)
floor(595, 482, 610, 493, 2.75)
floor(614, 478, 651, 493, 2.75)
floor(595, 493, 651, 565, 2.75)
floor(614, 565, 651, 566, 2.75)
flight(618, 566, 632, 572, 2.4, 2.75, 'north')

// Walled shard garden above the clay pit.
floor(690, 504, 720, 534, 3)
floor(701, 534, 724, 591, 3)
flight(690, 534, 701, 553, 2.4, 3, 'north')
floor(690, 553, 701, 573, 2.4)
floor(690, 573, 701, 591, 3)

// Short walk and the slope into the pit.
floor(518, 499, 550, 529, 2.4)
floor(550, 508, 554, 529, 2.4)
floor(518, 529, 550, 568, 2.4)
floor(550, 538, 554, 558, 2.4)
floor(518, 568, 618, 580, 2.4)
floor(618, 572, 632, 580, 2.4)
floor(632, 566, 651, 580, 2.4)
floor(524, 580, 615, 609, 2.4)
floor(615, 580, 632, 610, 2.4)
floor(632, 580, 651, 611, 2.4)
floor(651, 548, 690, 612, 2.4)
floor(632, 611, 651, 640, 2.4, 0, -1.2)
floor(651, 612, 690, 640, 2.4, 0, -1.2)
floor(690, 591, 724, 643, 1.2)
floor(632, 640, 690, 675, 1.2)
floor(690, 643, 705, 670, 1.2)
bend('NW', 705, 643, 724, 670, 1.2)
bend('NW', 690, 670, 705, 675, 1.2)

// Mid, the bench and the lane that turns south past the outside stair.
floor(368, 488, 427, 524, 1.65)
floor(368, 478, 380, 488, 1.65)
floor(400, 481, 468, 488, 1.65)
floor(427, 488, 463, 524, 1.65)
floor(463, 488, 468, 499, 1.65)
floor(463, 499, 518, 529, 1.65, .75)
floor(427, 524, 463, 529, 1.65)
floor(427, 529, 467, 548, 1.65)
floor(427, 548, 453, 587, 1.65)
flight(453, 548, 467, 567, 1.65, 3.38, 'south')
floor(453, 567, 467, 577, 3.38)
flight(456, 577, 467, 596, 3.38, attic, 'south')
floor(456, 596, 467, 600, attic)
floor(453, 577, 456, 600, 1.65)

// The alley under the bridge, up to the raised corner behind a parapet.
floor(221, 587, 298, 634, 1.05, .25)
bend('NW', 298, 625, 306, 634, 1.3)
floor(298, 587, 403, 614, 1.3, .35)
floor(298, 614, 357, 625, 1.3, .2)
floor(403, 587, 453, 614, 1.65)
floor(453, 600, 467, 614, 1.65)
floor(357, 614, 418, 625, 2.4)
floor(360, 625, 418, 636, 2.4)
floor(418, 614, 436, 636, 2.4, -.75)
floor(436, 614, 467, 636, 1.65)

// Back alley, one step of the hill above mid.
floor(361, 636, 377, 641, 2.4)
floor(359, 641, 377, 704, 2.4)
floor(377, 685, 381, 700, 2.4)
floor(381, 680, 388, 706, 2.4)
floor(388, 679, 420, 706, 2.4)
floor(420, 679, 436, 706, 2.4, -.75)
floor(439, 636, 467, 639, 1.65)
floor(447, 639, 467, 641, 1.65)
floor(447, 641, 467, 661, 1.65)
floor(436, 661, 439, 706, 1.65)
floor(439, 661, 463, 712, 1.65)
floor(463, 661, 467, 680, 1.65)
floor(463, 700, 469, 712, 1.65)
floor(463, 680, 469, 700, 1.65)
floor(469, 686, 484, 700, 1.65, .75)
floor(484, 683, 498, 700, 2.4)
floor(498, 687, 516, 700, 2.4)

// West apartments. The rooms stand on solid ground up to the alley.
floor(226, 571, 244, 582, upstairs)
floor(244, 536, 275, 585, upstairs)
floor(253, 585, 270, 587, upstairs)
floor(275, 532, 328, 555, upstairs)
floor(275, 555, 299, 585, upstairs)
floor(307, 555, 324, 562, upstairs)
floor(308, 562, 320, 566, upstairs)
floor(299, 566, 336, 569, upstairs)
floor(299, 569, 358, 587, upstairs)
floor(249, 634, 276, 637, upstairs)
floor(249, 637, 290, 674, upstairs)
floor(249, 674, 269, 691, upstairs)
floor(290, 653, 308, 670, upstairs)
flight(308, 653, 336, 670, 2.4, upstairs, 'west')
floor(336, 653, 359, 670, 2.4)

// East apartments, reached from the boiler room, mid and the back alley.
floor(498, 533, 516, 550, 2.4)
floor(516, 534, 518, 548, 2.4)
flight(498, 550, 516, 584, 2.4, attic, 'south')
floor(498, 584, 516, 651, attic)
flight(498, 651, 516, 687, 2.4, attic, 'north')
floor(516, 597, 519, 610, attic)
floor(467, 582, 497, 622, attic)
floor(467, 622, 489, 637, attic)
floor(497, 586, 498, 596, attic)
floor(489, 631, 498, 651, attic)
floor(516, 631, 615, 651, attic)
floor(598, 614, 632, 631, attic)
floor(615, 610, 632, 614, attic)

// The drain under mid. It is only high enough to crawl through. The far
// stair starts a body's width outside, where there is room to step up.
export const drain = .2
export const crawlway = [
  flight(347, 478, 358, 488, drain, 1.2, 'west'),
  floor(358, 478, 368, 570, drain),
  flight(358, 570, 368, 587, drain, 1.51, 'south'),
]

// The slab that carries mid over it.
export const drainCover = plot('deck', 358, 488, 368, 524, 1.45, 1.65)

export const corners = edges
