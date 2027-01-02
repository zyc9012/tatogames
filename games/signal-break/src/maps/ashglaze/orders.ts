import { footprint, inside, topAt, type Point } from '../geometry.ts'
import { split, watch, type Playbook } from '../playbook.ts'
import { courts, decks, sites, spot, starts } from './layout.ts'
import { attic, floors, upstairs } from './plan.ts'

// Survey coordinates standing on whichever storey is nearest the given height.
export function post(x: number, z: number, near = 2): Point {
  const p = spot(x, z, near)
  let best: number | undefined
  for (const s of [...floors, ...decks]) {
    if (!inside(footprint(s).reverse(), p)) continue
    const y = topAt(s, p.x, p.z)
    if (best === undefined || Math.abs(y - near) < Math.abs(best - near)) best = y
  }
  if (best === undefined) throw new Error(`No floor at ${x}, ${z}`)
  return { ...p, y: best }
}

// Where the attackers regroup before each way in.
const logs = watch(post(338, 398), post(362, 330))
const bend = watch(post(372, 303), post(438, 236))
const lane = watch(post(442, 262), post(438, 178))
const garden = watch(post(392, 74), post(372, 122))
const lowerMid = watch(post(338, 512), post(424, 508))
const upperMid = watch(post(508, 514), post(538, 452))
const long = watch(post(538, 446), post(650, 420))
const short = watch(post(536, 560), post(612, 588))
const studio = watch(post(478, 606, attic), post(507, 612, attic))
const corridor = watch(post(576, 641, attic), post(608, 634, attic))
const backStair = watch(post(490, 693), post(507, 664, 4))

// Even short matches sample both courts without a predictable alternation.
const attacks = [
  [
    split('a', long, short, short),
    split('b', logs, bend, lane),
    split('a', studio, short, long),
    split('b', bend, lowerMid, lowerMid),
  ],
  [
    split('b', lane, garden, lane),
    split('a', backStair, upperMid, long),
    split('b', logs, garden, lane),
    split('a', corridor, short, long),
  ],
]

const aLong = watch(post(676, 430), post(545, 424))
const aArch = watch(post(597, 389), post(537, 420))
const aStudy = watch(post(694, 421), post(600, 424))
const aLane = watch(post(672, 466), post(672, 590))
const aSlot = watch(post(602, 488), post(640, 560))
const aCrates = watch(post(604, 542), post(604, 592))
const aCart = watch(post(646, 603), post(560, 588))
const aPit = watch(post(642, 624), post(590, 590))
const bLane = watch(post(438, 152), post(438, 262))
const bRoad = watch(post(506, 164), post(440, 200))
const bGate = watch(post(401, 190), post(437, 212))
const bShed = watch(post(326, 172), post(420, 181))
const bQuad = watch(post(346, 198), post(428, 184))
const bGarden = watch(post(389, 96), post(424, 180))
const bFront = watch(post(390, 284), post(350, 345))
const upper = { ...watch(post(538, 492), post(474, 514)), mobile: true }
const corner = { ...watch(post(541, 455), post(520, 514)), mobile: true }
const deep = { ...watch(post(549, 520), post(470, 512)), mobile: true }

// Slot zero may be human. The other four still cover both courts and mid, and
// slot three, which saves up for the AWP, gets a long line of sight or company.
const defenses = [
  [bQuad, aSlot, upper, bLane, aArch],
  [aCrates, bShed, upper, aStudy, bRoad],
  [bFront, aCart, corner, bLane, aStudy],
  [aLane, bRoad, deep, aCart, bShed],
  [bRoad, aCrates, corner, bFront, aStudy],
  [aCart, bRoad, upper, aArch, bGate],
]

const relief = {
  a: watch(post(612, 408), post(640, 500)),
  b: bRoad,
}

const cover = {
  a: [aCrates, aPit, aLong, aSlot, watch(post(648, 485), post(660, 592))],
  b: [watch(post(364, 113), post(428, 182)), bShed, bGarden, watch(post(392, 214), post(424, 182)), bGate],
}

const patrol = [
  sites.a, sites.b, post(262, 566, upstairs), post(340, 430), post(438, 170), post(600, 420), post(400, 602), post(538, 560),
  post(482, 612, attic), post(692, 372), post(712, 420), post(620, 240), post(571, 260), post(395, 62), post(500, 108),
  post(664, 640), post(706, 520), post(400, 692), post(200, 570), post(215, 490), post(345, 352), post(560, 641, attic),
  starts.attacker, starts.defender,
].map(p => p === sites.a ? post(640, 508) : p === sites.b ? post(384, 184) : p)

export const playbook: Playbook = {
  centres: { a: post(640, 508), b: post(384, 180) }, areas: courts,
  plants: {
    a: [post(642, 508), post(603, 534), post(622, 546), post(604, 490)],
    b: [post(384, 180), post(360, 184), post(352, 148), post(390, 146)],
  },
  attacks, defenses, relief, cover, patrol,
  formations: {
    attacker: [starts.attacker, post(88, 528), post(70, 540), post(84, 506), post(88, 552)],
    defender: [starts.defender, post(684, 244), post(684, 290), post(696, 252), post(696, 280)],
  },
}
