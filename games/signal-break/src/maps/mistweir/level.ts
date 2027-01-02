import { Navigation } from '../../ai/navigation.ts'
import type { Text } from '../../ui/locale.ts'
import { square } from '../extent.ts'
import type { Point } from '../geometry.ts'
import type { Level } from '../level.ts'
import { deploy } from '../playbook.ts'
import { balcony, climb, courts, culverts, decks, frame, parapets, props, rails, sites, solids } from './layout.ts'
import { playbook, post } from './orders.ts'
import { bank, dock, dormitory, drain, flights, floors, hall, mx, mz, treads, tunnel } from './plan.ts'

// First match wins, in plan units. A fifth number is the lowest height that
// belongs to the area, so an upper storey comes before what lies below it.
const zones: readonly (readonly [keyof Text, number, number, number, number, number?])[] = [
  ['platform', 555, 587, 601, 661, 4],
  ['hallStairs', 738, 517, 793, 611],
  ['turbines', 566, 606, 793, 707, 3],
  ['dormitory', 133, 26, 361, 75],
  ['kitchen', 317, 74, 363, 138],
  ['terrace', 65, 31, 133, 93],
  ['foyer', 462, 20, 539, 80],
  ['television', 538, 20, 706, 64],
  ['rearPassage', 363, 76, 540, 140],
  ['canteen', 72, 264, 248, 363],
  ['aqueduct', 252, 93, 345, 194],
  ['b', 12, 73, 253, 265],
  ['stairwell', 314, 216, 367, 299],
  ['watchRoom', 261, 299, 342, 462],
  ['gallery', 395, 376, 462, 475],
  ['a', 456, 520, 488, 550],
  ['relays', 298, 462, 468, 528],
  ['walkway', 345, 143, 589, 318],
  ['spillway', 340, 282, 589, 377],
  ['forecourt', 484, 226, 677, 405],
  // The dock where the attackers start, also named by the last line of zone().
  ['south', 781, 178, 872, 297],
  ['revetment', 591, 63, 852, 240],
  ['lane', 208, 355, 269, 471],
  ['guardPost', 347, 666, 424, 756],
  ['greatStair', 218, 666, 348, 738],
  ['north', 141, 470, 283, 668],
  ['spares', 486, 498, 621, 549],
  ['a', 380, 527, 601, 730],
  ['driveway', 621, 519, 679, 569],
  ['penstock', 678, 417, 789, 569],
  ['damRamp', 783, 297, 828, 457],
  ['strip', 751, 297, 861, 519],
]

// The drain runs below other places, so its height tells it from them.
function zone({ x, y, z }: Point): keyof Text {
  if (y < .9 && z > mz(105) && z < mz(291) && x > mx(344) && x < mx(494)) return 'underpass'
  const area = zones.find(([, x0, z0, x1, z1, low = -Infinity]) =>
    x >= mx(x0) && x <= mx(x1) && z >= mz(z0) && z <= mz(z1) && y >= low)
  return area?.[0] ?? 'south'
}

function navigation() {
  // The treads would split each stair into ledges narrower than a cell.
  const map = new Navigation(solids.filter(s => s.surface !== 'step'), [...floors, ...decks], { flights })
  map.linkLadder(climb)
  // Off the end of the dormitory, down into the watch room, off the platform
  // over the cases in front of it.
  map.linkDrop(post(138, 50, dormitory), post(126, 50, bank))
  map.linkDrop(post(150, 69, dormitory), post(150, 80))
  map.linkDrop(post(326, 294, bank), post(326, 306))
  map.linkDrop(post(565, 595, hall), post(534, 594, dock))
  map.linkDrop(post(476, 545, bank), post(470, 556))
  return map
}

// What the survey draws on its floors: goods, piers, parapets and rails.
const cover = [...props.filter(p => !p.extra).map(p => p.solid), ...frame.piers, ...parapets, ...rails]

export const level: Level = {
  extent: square,
  solids, sites, zone, navigation,
  spawns: { attacker: playbook.formations.attacker[0], defender: playbook.formations.defender[0] },
  floors: [...floors.filter(s => !tunnel.includes(s)), ...culverts], decks: balcony,
  chart: { ground: [drain, bank], treads, cover, courts, culverts },
  round: (map, side, round, seed, difficulty) => deploy(solids, playbook, map, side, round, seed, difficulty),
}
