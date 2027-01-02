import { footprint, inside, topAt, type Point } from '../geometry.ts'
import { split, watch, type Playbook } from '../playbook.ts'
import { courts, decks, spot, starts } from './layout.ts'
import { bank, channel, dock, dormitory, drain, floors, hall, passage, yard } from './plan.ts'

// Survey coordinates standing on whichever storey is nearest the given height.
export function post(x: number, z: number, near = yard): Point {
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
const ramp = watch(post(702, 512, channel), post(640, 545, dock))
const turbines = watch(post(640, 684, hall), post(578, 690, hall))
const hallStairs = watch(post(765, 590, passage), post(765, 640, hall))
const gallery = watch(post(429, 366, channel), post(429, 440))
const entry = watch(post(300, 56, bank), post(230, 54, dormitory))
const bunks = watch(post(222, 50, dormitory), post(150, 54, dormitory))
const kitchen = watch(post(332, 112, bank), post(320, 60, bank))
const walkway = watch(post(396, 252), post(392, 170))
const arches = watch(post(330, 170), post(232, 160))

// Even short matches sample both courts without a predictable alternation.
const attacks = [
  [
    split('a', ramp, ramp, gallery),
    split('b', bunks, walkway, entry),
    split('a', turbines, ramp, turbines),
    split('b', kitchen, arches, bunks),
  ],
  [
    split('b', walkway, arches, entry),
    split('a', ramp, turbines, gallery),
    split('b', bunks, bunks, entry),
    split('a', hallStairs, gallery, ramp),
  ],
]

const aPlatform = watch(post(472, 536, bank), post(640, 540, dock))
const aGuard = watch(post(372, 700, dock), post(560, 640, dock))
const aRelays = watch(post(404, 500), post(429, 440))
const aBalcony = watch(post(566, 622, dock), post(616, 532, dock))
const aSpares = watch(post(502, 530, dock), post(630, 545, dock))
const aBench = watch(post(410, 604), post(560, 640, hall))
const aCorner = watch(post(536, 690, dock), post(560, 630, hall))
const bVan = watch(post(119, 50, bank), post(160, 50, dormitory))
const bBench = watch(post(44, 146), post(258, 114))
const bCanteen = watch(post(169, 296), post(236, 120))
const bShort = watch(post(236, 236), post(258, 170))
const bSlab = watch(post(138, 180), post(258, 170))
const bArch = watch(post(300, 170), post(390, 170))
const bDoor = watch(post(84, 280), post(120, 120))
const bPier = watch(post(94, 196), post(200, 120))
const nest = { ...watch(post(330, 338), post(540, 345, channel)), mobile: true }
const link = { ...watch(post(429, 458), post(429, 390, channel)), mobile: true }
const short = { ...watch(post(396, 236), post(420, 300)), mobile: true }

// Slot zero may be human. The other four still cover both courts and mid, and
// slot three, which saves up for the AWP, gets a long line of sight or company.
const defenses = [
  [bCanteen, aGuard, nest, bBench, aPlatform],
  [bSlab, aBalcony, link, bArch, aRelays],
  [aSpares, bCanteen, link, aGuard, bArch],
  [aPlatform, bSlab, nest, aBench, bVan],
  [bShort, aGuard, nest, bVan, aBench],
  [aPlatform, bPier, short, bDoor, aCorner],
]

const relief = {
  a: watch(post(410, 566), post(480, 640)),
  b: watch(post(236, 240), post(170, 160)),
}

const cover = {
  a: [aGuard, aPlatform, aBench, aBalcony, watch(post(520, 670, dock), post(470, 660))],
  b: [bCanteen, bBench, bVan, bShort, watch(post(290, 120), post(200, 150))],
}

const patrol = [
  post(474, 663), post(130, 156), post(222, 50, dormitory), post(332, 112, bank), post(420, 92, bank), post(600, 40, dock),
  post(640, 104, channel), post(630, 170, channel), post(630, 300), post(440, 350, channel), post(460, 296), post(404, 200),
  post(300, 170), post(90, 330), post(180, 330), post(320, 400), post(236, 420), post(400, 500), post(429, 430), post(330, 260, bank),
  post(356, 200, drain), post(560, 530, dock), post(700, 540, channel), post(810, 350), post(842, 400, dock), post(765, 590, bank),
  post(700, 640, hall), post(370, 700, dock), post(578, 630, hall), starts.attacker, starts.defender,
]

export const playbook: Playbook = {
  centres: { a: post(476, 652), b: post(143, 154, yard + .12) }, areas: courts,
  plants: {
    a: [post(474, 652), post(456, 654), post(488, 668), post(450, 680)],
    b: [post(143, 156, yard + .12), post(146, 128, yard + .12), post(118, 168, yard + .12), post(138, 188, yard + .12)],
  },
  attacks, defenses, relief, cover, patrol,
  formations: {
    attacker: [starts.attacker, post(812, 222, dock), post(846, 222, dock), post(812, 256, dock), post(846, 256, dock)],
    defender: [starts.defender, post(222, 572, channel), post(250, 572, channel), post(222, 612, channel), post(250, 612, channel)],
  },
}
