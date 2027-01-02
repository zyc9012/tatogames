import { Navigation } from '../../ai/navigation.ts'
import type { Text } from '../../ui/locale.ts'
import { square } from '../extent.ts'
import { edge, type Point } from '../geometry.ts'
import type { Level } from '../level.ts'
import { deploy } from '../playbook.ts'
import { courts, decks, props, sites, solids } from './layout.ts'
import { playbook, post } from './orders.ts'
import { attic, crawlway, drainCover, flights, floors, mx, mz, stairs, upstairs } from './plan.ts'

// First match wins, in plan units. A fifth number is the lowest height that
// belongs to the area, so an upper storey comes before the street below it.
const zones: readonly (readonly [keyof Text, number, number, number, number, number?])[] = [
  ['bridge', 249, 587, 277, 637, 3.8],
  ['loggia', 299, 562, 358, 596, 3.8],
  ['parlour', 241, 529, 330, 587, 3.8],
  ['westRooms', 249, 637, 337, 692, 2.6],
  ['windowRoom', 453, 580, 498, 638, 4.6],
  ['lookout', 632, 611, 646, 652, 4.6],
  ['eastRooms', 489, 604, 633, 652, 4.6],
  ['boilers', 498, 533, 518, 687, 2.2],
  ['kitchen', 667, 351, 719, 392],
  ['study', 690, 390, 730, 436],
  ['arch', 587, 350, 608, 400],
  ['kiln', 414, 86, 456, 128],
  ['packing', 447, 56, 526, 132],
  ['garden', 379, 39, 447, 98],
  ['b', 317, 93, 425, 222],
  ['kilnLane', 377, 137, 491, 311],
  ['bend', 307, 265, 398, 407],
  ['wellRoad', 491, 130, 584, 191],
  ['highWalk', 561, 177, 584, 295],
  ['north', 654, 213, 713, 320],
  ['wellCourt', 561, 130, 713, 352],
  ['a', 595, 478, 651, 567],
  ['shards', 690, 504, 725, 592],
  ['pit', 632, 612, 725, 676],
  ['long', 510, 399, 705, 548],
  ['short', 518, 529, 691, 612],
  ['upperMid', 463, 464, 555, 530],
  ['lowerMid', 322, 420, 358, 530],
  ['mid', 357, 478, 468, 614],
  ['backAlley', 336, 624, 517, 713],
  ['alley', 221, 587, 468, 640],
  ['ramp', 230, 450, 348, 479],
  ['southWest', 98, 529, 222, 671],
  ['woodLane', 106, 497, 187, 579],
  ['lowerYard', 186, 450, 267, 588],
]

// The drain runs below mid, so tell its floor from the paving above.
function zone({ x, y, z }: Point): keyof Text {
  if (y < 1.1 && x > mx(357) && x < mx(369) && z > mz(477) && z < mz(588)) return 'drain'
  const area = zones.find(([, x0, z0, x1, z1, low = -Infinity]) =>
    x >= mx(x0) && x <= mx(x1) && z >= mz(z0) && z <= mz(z1) && y >= low)
  return area?.[0] ?? 'south'
}

function navigation() {
  // The treads would split each stair into ledges narrower than a cell.
  const map = new Navigation(solids.filter(s => s.surface !== 'step'), [...floors, ...decks], { crawlways: crawlway, flights })
  map.linkDrop(post(326.5, 588, upstairs), post(326.5, 608))
  map.linkDrop(post(639, 642, attic), post(657, 642))
  map.linkDrop(post(625, 617, attic), post(625, 588))
  return map
}

export const level: Level = {
  extent: square,
  solids, sites, zone, navigation,
  spawns: { attacker: playbook.formations.attacker[0], defender: playbook.formations.defender[0] },
  // The slab over the drain is part of the street, not a storey above it.
  floors: [...floors.filter(s => !crawlway.includes(s)), drainCover], decks: decks.filter(s => s !== drainCover),
  chart: { ground: [0, 3], treads: stairs.map(edge), cover: props.map(p => p.solid), courts },
  round: (map, side, round, seed, difficulty) => deploy(solids, playbook, map, side, round, seed, difficulty),
}
