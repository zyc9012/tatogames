import { choices } from '../choices.ts'
import { Frame } from '../fabric.ts'
import { creeper, fern, litter, plant, tuft, weed } from '../flora.ts'
import { faces } from './faces.ts'
import type { Kit } from './details.ts'
import { decks, props, solids } from './layout.ts'
import { mx, mz } from './plan.ts'
import { trace } from '../../simulation/collision.ts'

const moss = 0xa9b58c, fresh = 0xc2cf9f

// Ferns and grass take hold where nobody walks: along the walls, on ledges
// and on top of the retaining walls.
export function growth(kit: Kit) {
  for (const [i, { a, b, normal, low, high, ground, ceiling, mass }] of faces.entries()) {
    if (ceiling !== undefined) continue
    const length = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (length < .8) continue
    const { between, chance } = choices(a[0] + i, a[1])
    const f = new Frame(kit.fabric, ...a, normal)

    // Over the top of the hillside walls. Bushes are only ever seen from below.
    if (mass.building === 'terrace' && Math.max(...high) > 4) {
      for (let u = between(.2, 1); u < length; u += between(.9, 2.1)) {
        const leafy = chance(.7), p = f.at(u, high[0], -(leafy ? between(.14, .5) : between(.25, 1.1)))
        if (leafy) fern(kit, p.x, high[0] + .07, p.z, between(.75, 1.25))
        else plant(kit, 'bush', p.x, high[0] + .1, p.z, between(.7, 1.35), 3, chance(.4) ? fresh : moss)
      }
      for (let u = between(0, 5); u < length - 2; u += between(5, 13))
        creeper(kit, f, u, Math.min(length, u + between(1.2, 3)), high[0] - .05, between(.8, 1.9))
    }

    // Out of the crack at the foot of the wall, two or three together.
    if (Math.abs(low[0] - ground[0]) > .05) continue
    for (let u = between(.5, 7); u < length - .3; u += between(4, 13)) {
      for (let k = Math.round(between(1, 3)); k > 0; k--) {
        const v = Math.max(.15, Math.min(length - .15, u + between(-.45, .45)))
        const y = ground[0] + (ground[1] - ground[0]) * v / length, p = f.at(v, y, between(.02, .07))
        const free = !trace(solids, { x: p.x, y: y + .5, z: p.z }, { x: normal[0], y: 0, z: normal[1] }, .02, .5)
        if (!free || decks.some(d => d.top > y - .1 && p.x > d.x0 && p.x < d.x1 && p.z > d.z0 && p.z < d.z1)) continue
        const away = Math.atan2(-normal[1], normal[0])
        if (chance(.62)) tuft(kit, p.x, y, p.z, between(.09, .2), away)
        else if (chance(.7)) weed(kit, p.x, y, p.z, between(.07, .13), away)
        else fern(kit, p.x, y, p.z, between(.2, .34), away)
      }
    }
  }

  for (const { kind, solid } of props) {
    if (kind !== 'planter') continue
    const [x, z] = [(solid.x0 + solid.x1) / 2, (solid.z0 + solid.z1) / 2]
    for (const o of [-.24, .24])
      fern(kit, x + o * Math.min(1, solid.x1 - solid.x0), solid.top - .04, z + o * Math.min(1, solid.z1 - solid.z0), .62)
  }

  // Needles and leaves that the rain washed into corners.
  for (const [x, z, y] of [
    [70, 200, 1.5], [246, 258, 1.5], [20, 183, 1.5], [660, 398, 1.5], [492, 398, 1.5], [408, 262, 1.5], [604, 262, 1.5], [213, 466, 0],
    [262, 640, 0], [330, 724, 2.4], [540, 700, 2.4], [660, 505, 2.4], [796, 410, .1], [850, 508, 2.4], [722, 500, 0], [806, 80, 0],
    [602, 74, 0],
  ] as const) litter(kit, mx(x), y + .004, mz(z), 1.2 + (x % 7) * .1)
}
