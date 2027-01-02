import { Navigation } from '../../ai/navigation.ts'
import type { Text } from '../../ui/locale.ts'
import type { Extent } from '../extent.ts'
import type { Point } from '../geometry.ts'
import type { Level } from '../level.ts'
import { deploy } from '../playbook.ts'
import { bodyOf, plump } from './bodies.ts'
import { bridge, courts, galleries, ladders, partitions, props, siloBodies, sites, solids, terraces, vesselBodies } from './layout.ts'
import { playbook, post } from './orders.ts'
import { above, bedrock, below, crawlways, divide, gallery, landing, mx, mz, pit, ring, roof, stop, terrace, yard } from './plan.ts'

export const extent: Extent = { east: 168, south: 90, bottom: -7, top: 13, eaves: 9 }

type Zone = readonly [keyof Text, number, number, number, number, number?]
// First match wins, in plan units. A fifth number is the lowest height that
// belongs to the area, so an upper floor comes before what lies below it.
const upstairs: readonly Zone[] = [
  ['silo', 355, 464, 402, 511, 6.4], ['pitheadRoof', 315, 337, 399, 460, 5],
  ['sackDeck', 383, 382, 399, 426, 2], ['highGallery', 476, 340, 519, 371, 2], ['tieBeams', 397, 339, 480, 439, 2],
  ['gatehouse', 315, 392, 341, 437], ['ironDoor', 341, 434, 399, 459], ['dispatch', 341, 338, 367.5, 381], ['cores', 367.5, 338, 397, 381],
  ['pithead', 341, 381, 397, 434], ['assay', 397, 406, 421, 438], ['porch', 421, 474, 462, 502], ['a', 397, 338, 480, 474],
  ['underGallery', 480, 338, 521, 371.5], ['lockers', 480, 371.5, 521, 396],
  ['westPassage', 377, 292, 402, 340], ['eastPassage', 475, 292, 502, 340], ['winch', 400, 209, 477, 246],
  ['rampHouse', 400, 246, 477, 336],
  ['worksYard', 501, 481, 529.5, 494], ['shed', 509, 481, 599, 562.5], ['shelter', 501, 534, 543, 576], ['north', 547, 338, 746, 423],
  ['south', 47, 369, 200, 458], ['worksGate', 200, 401, 273.5, 451],
]
const downstairs: readonly Zone[] = [
  ['haulage', 411, 245, 467, 339], ['airDuct', 449, 454, 482.5, 460], ['airDuct', 413, 459, 456, 474.4],
  ['pumpRoom', 480, 347, 524, 402], ['bench', 403, 337, 480, 458, -5.4], ['b', 403, 337, 480, 458],
  ['lampRoom', 378, 446, 404, 474], ['airway', 370, 474, 482.5, 492], ['doubleDoors', 480, 402, 528, 427],
  ['saltTunnel', 482, 427, 499.2, 526],
  ['brineTanks', 499.2, 499, 548, 526], ['adit', 522, 525, 544, 575], ['shelter', 501, 534, 543, 576],
]

function zone({ x, y, z }: Point): keyof Text {
  const area = (y < divide ? downstairs : upstairs).find(([, x0, z0, x1, z1, low = -Infinity]) =>
    x >= mx(x0) && x <= mx(x1) && z >= mz(z0) && z <= mz(z1) && y >= low)
  return area?.[0] ?? 'worksYard'
}

function navigation() {
  // The treads would split each stair into ledges narrower than a cell.
  const map = new Navigation(solids.filter(s => s.surface !== 'step'),
    [...above.floors, ...below.floors, ...galleries, bridge, ...terraces], { flights: [...above.flights, ...below.flights], crawlways })
  for (const l of Object.values(ladders)) map.linkLadder(l)
  // Through the gaps in the railings, and off the roof.
  map.linkDrop(post(473, 418, gallery), post(465, 418))
  map.linkDrop(post(416.5, 435, gallery), post(416.5, 443))
  map.linkDrop(post(408.5, 395, ring), post(415.5, 395, pit))
  map.linkDrop(post(467.5, 430, ring), post(460.5, 430, pit))
  map.linkDrop(post(428, 449.5, ring), post(428, 442.5, pit))
  map.linkDrop(post(319, 425, roof), post(312, 425))
  map.linkDrop(post(350, 456.5, roof), post(350, 463.5))
  return map
}

// The survey of each storey also shows what one sees of the other: the foot of
// both ways down from above, and from below the lanes that lead there.
const [well, foot] = [below.floors[0]!, below.floors.find(s => s.bottom === bedrock && s.top === stop)!]
const sunk = above.floors.filter(s => s.bottom === bedrock)
const drawn = [...partitions, ...vesselBodies, ...props.filter(p => !p.extra).flatMap(p => plump.has(p.kind) ? bodyOf(p) : [p.solid])]

export const level: Level = {
  extent, solids, sites, zone, navigation,
  spawns: { attacker: playbook.formations.attacker[0], defender: playbook.formations.defender[0] },
  floors: [well, foot, ...above.floors, ...galleries, ...siloBodies], decks: [],
  chart: { ground: [landing, terrace], treads: above.treads, cover: drawn.filter(s => s.bottom >= divide), courts: { a: courts.a } },
  basement: {
    ceiling: divide, sites: ['b'], floors: [...sunk, ...below.floors, bridge], decks: [],
    chart: { ground: [pit, yard], treads: below.treads, cover: drawn.filter(s => s.bottom < divide || s.z1 < mz(292)),
      courts: { b: courts.b } },
  },
  round: (map, side, round, seed, difficulty) => deploy(solids, playbook, map, side, round, seed, difficulty),
}
