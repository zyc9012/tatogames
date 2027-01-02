import { footprint, inside, topAt, type Point } from '../geometry.ts'
import { split, watch, type Playbook } from '../playbook.ts'
import { bridge, courts, galleries, spot, starts, terraces } from './layout.ts'
import { above, below, divide, gallery, landing, mx, mz, pit, ring, terrace, tunnel, yard } from './plan.ts'

// Survey coordinates standing on whichever floor is nearest the given height.
export function post(x: number, z: number, near = yard): Point {
  const p = spot(x, z, near)
  let best: number | undefined
  for (const s of [...above.floors, ...below.floors, ...galleries, bridge, ...terraces]) {
    if (!inside(footprint(s).reverse(), p)) continue
    const y = topAt(s, p.x, p.z)
    if (best === undefined || Math.abs(y - near) < Math.abs(best - near)) best = y
  }
  if (best === undefined) throw new Error(`No floor at ${x}, ${z}`)
  return { ...p, y: best }
}

// Where the attackers regroup before each way in.
const hutDoor = watch(post(391.5, 427), post(412, 420))
const ironDoor = watch(post(389, 446), post(412, 446))
const porch = watch(post(441, 488), post(441, 440))
const beams = watch(post(410, 418, gallery), post(460, 372))
const passage = watch(post(488, 318), post(488, 352))
const haulage = watch(post(445, 306, ring), post(438, 360, pit))
const winch = watch(post(438, 239, landing), post(438, 290, ring))
const tanks = watch(post(516, 514, tunnel), post(490, 470, tunnel))
const saltTunnel = watch(post(491, 462, tunnel), post(490, 415, pit))
const airway = watch(post(392, 482, ring), post(396, 455, ring))

// Even short matches sample both sites without a predictable alternation.
const attacks = [
  [
    split('a', hutDoor, ironDoor, porch),
    split('b', haulage, haulage, saltTunnel),
    split('a', ironDoor, beams, passage),
    split('b', saltTunnel, winch, tanks),
  ],
  [
    split('b', haulage, haulage, airway),
    split('a', porch, hutDoor, porch),
    split('b', saltTunnel, haulage, tanks),
    split('a', hutDoor, beams, ironDoor),
  ],
]

const aGallery = watch(post(505, 366, gallery), post(441, 440))
const aHigh = watch(post(484, 352, gallery), post(410, 446))
const aBeams = watch(post(473, 398, gallery), post(412, 446))
const aCorner = watch(post(468, 350), post(412, 446))
const aSouth = watch(post(468, 444), post(400, 446))
const aUnder = watch(post(488, 352), post(420, 440))
const aSacks = watch(post(448, 372), post(411, 402))
const bBench = watch(post(468.5, 395, ring), post(438, 330, ring))
const bWest = watch(post(408, 420, ring), post(438, 330, ring))
const bBack = watch(post(448, 442, pit), post(438, 350, ring))
const bDoors = watch(post(512, 415, pit), post(490, 440, tunnel))
const bLamp = watch(post(396, 455, ring), post(392, 484, ring))
const bPit = watch(post(416, 440, pit), post(476, 415, pit))
const bWindow = watch(post(492, 366, ring), post(440, 345, ring))
const yardShed = { ...watch(post(520, 522), post(420, 520)), mobile: true }
const yardWall = { ...watch(post(541, 420), post(440, 520)), mobile: true }
const rampTop = { ...watch(post(464, 312), post(392, 302)), mobile: true }
const lockers = { ...watch(post(486, 391), post(505, 360)), mobile: true }

// Slot zero may be human. The other four still cover both sites and a way
// between them, and slot three, which saves up for the AWP, gets a long line.
const defenses = [
  [bBench, aHigh, yardShed, bWest, aCorner],
  [aGallery, bBack, rampTop, aBeams, bDoors],
  [bWest, aUnder, yardWall, bWindow, aSouth],
  [aSacks, bBench, yardShed, aGallery, bLamp],
  [bDoors, aBeams, rampTop, bPit, aHigh],
  [aCorner, bBench, lockers, bBack, aGallery],
]

const relief = {
  a: watch(post(466, 356), post(441, 400)),
  b: watch(post(440, 326, ring), post(438, 410, pit)),
}

const cover = {
  a: [aHigh, aGallery, aCorner, aUnder, watch(post(412, 446), post(441, 400))],
  b: [bBench, bWest, bWindow, bDoors, watch(post(440, 326, ring), post(438, 410, pit))],
}

const patrol = [
  post(443, 400), post(438, 412, pit), post(360, 412), post(330, 400), post(390, 360), post(356, 372), post(372, 440), post(442, 488),
  post(390, 316), post(488, 316), post(438, 324), post(438, 226, landing), post(438, 306, ring), post(408, 390, ring), post(468, 390, ring),
  post(500, 366, ring), post(512, 415, pit), post(491, 480, tunnel), post(530, 514, tunnel), post(450, 482, tunnel), post(390, 482, ring),
  post(391, 458, ring), post(500, 352), post(500, 392), post(410, 418, gallery), post(500, 350, gallery), post(390, 390, gallery),
  post(520, 515), post(565, 520), post(516, 548), post(470, 530), post(400, 545), post(330, 480), post(300, 420),
  post(565, 460), post(560, 380, terrace), post(700, 366, terrace), starts.attacker, starts.defender,
]

// The ramp house and the shelter over the adit only lead down to B.
const descents = [[377, 209, 502, 336], [501, 534, 543, 576]] as const
const ward = ({ x, y, z }: Point) => y < divide || descents.some(([x0, z0, x1, z1]) =>
  x > mx(x0) && x < mx(x1) && z > mz(z0) && z < mz(z1)) ? 'b' : 'a'

export const playbook: Playbook = {
  storeys: { divide, ward },
  centres: { a: post(443, 399), b: post(438, 415, pit) }, areas: courts,
  plants: {
    a: [post(431, 398), post(450, 399), post(429, 372), post(458, 372)],
    b: [post(422, 440, pit), post(454, 430, pit), post(418, 396, pit), post(450, 406, pit)],
  },
  attacks, defenses, relief, cover, patrol,
  formations: {
    attacker: [starts.attacker, post(156, 409), post(156, 421), post(138, 409), post(138, 421)],
    defender: [starts.defender, post(606, 346, terrace), post(606, 358, terrace), post(640, 346, terrace), post(640, 358, terrace)],
  },
}
