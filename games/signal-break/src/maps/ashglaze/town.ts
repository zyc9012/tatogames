import { footprint, type Solid } from '../geometry.ts'
import { fill } from '../survey.ts'
import { corners, drain, floors, mx, mz, plot, scale } from './plan.ts'

type Kind = 'house' | 'wall' | 'bank' | 'kiln'

export interface Lot {
  kind: Kind
  x0: number
  z0: number
  x1: number
  z1: number
  top: number
}

const lots: Lot[] = []

function lot(kind: Kind, x0: number, z0: number, x1: number, z1: number, top: number) {
  lots.push({ kind, x0, z0, x1, z1, top })
}

// Around the wharf, the wood lane and the lower yard.
lot('house', 80, 430, 120, 474, 5.8)
lot('wall', 98, 474, 120, 500, 4.2)
lot('wall', 98, 500, 116, 554, 4.2)
lot('house', 120, 432, 186, 500, 6.6)
lot('house', 143, 523, 186, 558, 6.2)
lot('house', 98, 574, 160, 601, 5.8)
lot('house', 145, 558, 160, 638, 5.8)
lot('house', 186, 420, 258, 468, 7.4)
lot('house', 258, 404, 328, 450, 8.2)
lot('wall', 40, 611, 118, 650, 4)
lot('wall', 98, 623, 121, 680, 4.6)
lot('house', 118, 656, 221, 700, 6.4)

// West apartments and the workshops around them.
lot('house', 256, 478, 322, 529, 7.4)
lot('house', 241, 529, 358, 587, 7.4)
lot('house', 221, 634, 249, 712, 7.4)
lot('house', 249, 674, 359, 712, 7.4)
lot('house', 270, 625, 360, 653, 7.4)
lot('house', 290, 670, 359, 674, 7.4)
lot('house', 368, 524, 427, 587, 8.2)
lot('house', 377, 636, 447, 685, 8)
lot('wall', 359, 700, 439, 728, 6)
lot('wall', 439, 700, 516, 728, 5.6)

// East apartments.
lot('house', 467, 529, 498, 582, 8.4)
lot('house', 467, 637, 498, 686, 8.4)
lot('house', 489, 622, 498, 631, 8.4)
lot('house', 516, 548, 524, 631, 8.4)
lot('house', 498, 529, 518, 534, 8.4)
lot('house', 516, 609, 615, 631, 8.4)
lot('house', 516, 651, 632, 690, 8.4)
lot('house', 497, 582, 498, 622, 8.4)
lot('house', 615, 631, 632, 651, 8.4)

// Along the Bend and the back of the kiln square.
lot('house', 262, 372, 328, 404, 8.2)
lot('house', 276, 296, 354, 372, 8.6)
lot('house', 316, 222, 377, 296, 7.8)
lot('house', 377, 222, 421, 265, 7.8)
lot('wall', 296, 80, 317, 240, 5.8)
lot('house', 317, 56, 338, 93, 6.8)
lot('house', 334, 66, 379, 107, 6.8)
lot('wall', 364, 30, 379, 66, 5.4)
lot('wall', 379, 26, 460, 39, 5.4)
lot('kiln', 402, 73, 456, 142, 7)
lot('house', 445, 131, 491, 164, 7.4)
lot('house', 447, 39, 485, 63, 6.6)
lot('house', 484, 60, 530, 88, 6.6)
lot('house', 524, 88, 548, 132, 7.2)
lot('house', 543, 106, 584, 147, 7.2)
lot('house', 584, 106, 646, 142, 7.8)

// Around the well court, kitchen and study.
lot('wall', 640, 128, 690, 160, 5.6)
lot('wall', 668, 142, 712, 214, 5.6)
lot('wall', 700, 200, 744, 345, 5.6)
lot('house', 579, 247, 654, 295, 8.4)
lot('house', 608, 350, 667, 400, 8)
lot('house', 667, 340, 744, 353, 6.4)
lot('house', 667, 392, 699, 412, 6.4)
lot('house', 690, 353, 744, 440, 6.4)
lot('house', 690, 435, 744, 504, 7.6)
lot('house', 561, 170, 584, 184, 5.2)

// The hall of celadon beside A keeps one height, also above its notched front.
lot('house', 550, 439, 560, 500, 8.8)

// The central block, tallest where the great kiln's chimneys rise.
lot('house', 527, 177, 561, 232, 8.6)
lot('house', 456, 190, 527, 251, 8)
lot('house', 466, 251, 520, 330, 7.6)
lot('house', 520, 232, 561, 300, 9)
lot('house', 520, 300, 587, 351, 7.8)
lot('house', 520, 351, 587, 401, 8.6)
lot('house', 480, 401, 527, 499, 8)
lot('house', 468, 464, 518, 499, 8)
lot('house', 380, 430, 480, 488, 7.6)
lot('house', 348, 406, 380, 478, 6.26)
lot('house', 356, 341, 430, 406, 7.8)
lot('house', 376, 308, 466, 341, 7.6)
lot('wall', 356, 300, 560, 500, 6.4)

// The grading hall beside A, and the cut banks of the clay pit.
lot('house', 550, 439, 651, 568, 8.8)
lot('bank', 632, 670, 744, 712, 5.4)
lot('bank', 697, 640, 744, 690, 5.4)
lot('bank', 720, 504, 744, 660, 6)

// Beyond the last wall there is only scenery. The river side stays open.
export const reach = { x0: 40, z0: 22, x1: 744, z1: 728 }

export interface Block {
  solid: Solid
  lot: Lot
}

function build(): Block[] {
  const x = (metres: number) => Math.round(metres / scale) + 43
  const z = (metres: number) => Math.round(metres / scale) + 32
  const taken = floors.map(s => ({ x0: x(s.x0), z0: z(s.z0), x1: x(s.x1), z1: z(s.z1) }))
  // The walls of the outside stair and the quay are lower than any house.
  taken.push({ x0: 220, z0: 529, x1: 226, z1: 587 }, { x0: reach.x0, z0: 440, x1: 61, z1: 640 })

  const rest: Lot = { kind: 'wall', ...reach, top: 5.6 }
  return fill([...lots, rest], taken)
    .map(({ lot, x0, z0, x1, z1 }) => ({ solid: plot('building', x0, z0, x1, z1, -3, lot.top), lot }))
}

export const blocks = build()

// A slanted corner is as tall as the lot it is cut from.
export const cutCorners = corners.map(wall => {
  const outline = footprint(wall)
  const x = outline.reduce((n, p) => n + p[0], 0) / outline.length
  const z = outline.reduce((n, p) => n + p[1], 0) / outline.length
  const lot = lots.find(l => x > mx(l.x0) && x < mx(l.x1) && z > mz(l.z0) && z < mz(l.z1))
  return { ...wall, top: lot?.top ?? wall.top }
})

// The house over the drain has to be hollow there.
export const drainRoof = plot('deck', 358, 524, 368, 565, drain + 1.25, 8.2)

