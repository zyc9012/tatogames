import { split, watch, type Playbook } from '../playbook.ts'
import { courts, sites, starts } from './layout.ts'
import { m, roadAt } from './plan.ts'

export function post(x: number, z: number, y = 0) {
  return { x: m(x), y, z: m(z) }
}

const long = watch(post(660, 258), post(661, 117, 3))
const short = watch(post(486, 229, 3.6), post(486, 138, 3.6))
const underpass = watch(post(508, 170), post(651, 190))
const tunnels = watch(starts.tunnels, post(83, 244, 1.65))
const lower = watch(post(252, 306), post(230, 328))
const doors = watch(post(265, 177, 1.65 * 54 / 76), post(206, 176, 1.65))
const throughWindow = watch(post(221, 98, 1.65), post(197, 98, 2.5))

// Even short matches sample both sites without a predictable A/B alternation.
const attacks = [
  [
    split('a', long, underpass, long),
    split('b', tunnels, tunnels, doors),
    split('a', short, short, long),
    split('b', lower, lower, doors),
  ],
  [
    split('b', tunnels, tunnels, throughWindow),
    split('a', long, short, long),
    split('b', doors, tunnels, doors),
    split('a', short, underpass, short),
  ],
]

const aBridge = watch(post(576, 104, 3.6), post(485, 170, 3.6))
const aLong = watch(post(657, 83, 3.6), long.at)
const aCross = watch(post(610, 143, 3.6), post(523, 172))
const aStairs = watch(post(492, 193, 3.6), post(482, 289, 1.8))
const aCorner = watch(post(645, 217), starts.long)
const bExit = watch(post(92, 128, 1.65), tunnels.at)
const bGate = watch(post(165, 199, 1.65), post(190, 179, 1.65))
const bWindow = watch(post(123, 99, 1.65), post(190, 98, 2.1))
const bClose = watch(post(80, 207, 1.65), post(87, 269, 1.65))
const bCross = watch(post(175, 143, 1.65), post(182, 176, 1.65))
const mid = post(348, 265)
const centre = { ...watch(post(350, 144), mid), mobile: true }
const west = { ...watch(post(324, 200), mid), mobile: true }
const east = { ...watch(post(358, 199), mid), mobile: true }

// Slot zero may be human. Each remaining lineup still covers both sites
// and has one mobile guard watching Mid.
const defenses = [
  [bGate, aBridge, centre, bExit, aLong],
  [aLong, bClose, aCorner, west, bWindow],
  [bWindow, east, bGate, aStairs, bExit],
  [aBridge, bCross, centre, aLong, bClose],
  [bCross, aStairs, bExit, aCorner, west],
  [aCorner, east, aBridge, bExit, bGate],
]

const relief = {
  a: watch(post(676, 201), post(664, 340)),
  b: watch(post(136, 181, 1.65), post(91, 214, 1.65)),
}

const cover = {
  a: [aCross, aBridge, watch(post(630, 92, 3.6), relief.a.at), watch(post(612, 104, 3.6), aLong.at), aLong],
  b: [watch(post(170, 85, 1.65), bCross.at), bWindow, bCross, bExit, bGate],
}

const patrol = [
  post(348, 254, 0), post(485, 170, 3.6), post(252, 306, 0), starts.tunnels, post(663, 259, 0),
  post(350, 311, 0), post(486, 289, 1.8), sites.b, post(110, 184, 1.65), post(645, 217, 0),
  sites.a, post(236, 98, 1.65), post(116, 501, 1.65), post(532, 532, 1.8), post(393, 304, 1.8),
  post(365, 479, 1.8), post(561, 181, 0), post(91, 102, 1.65), starts.long, starts.north, starts.south,
]

const formations: Playbook['formations'] = {
  attacker: [starts.south, ...([[325, 683], [363, 683], [295, 690], [394, 690]] as const).map(([x, z]) => post(x, z, roadAt(x)))],
  defender: [starts.north, post(455, 171, 0), post(434, 191, 0), post(419, 178, 0), post(462, 193, 0)],
}

export const playbook: Playbook = {
  centres: sites, areas: courts,
  plants: {
    a: [post(614, 128, 3.6), post(616, 146, 3.6), post(600, 108, 3.6), post(627, 110, 3.6)],
    b: [post(160, 99, 1.65), post(170, 120, 1.65), post(136, 84, 1.65), post(166, 71, 1.65)],
  },
  attacks, defenses, relief, cover, patrol, formations,
}
