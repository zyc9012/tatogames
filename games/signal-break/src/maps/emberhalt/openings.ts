import { choices } from '../choices.ts'
import { Frame } from '../fabric.ts'
import { window, type Kit } from './details.ts'
import { faces } from './faces.ts'
import { scale } from './plan.ts'
import { styleAt, styles } from './styles.ts'

// Walls that carry something else instead of windows, in plan units and metres.
const clear: readonly (readonly [x0: number, z0: number, x1: number, z1: number])[] = [
  // The front of the waiting hall and what stands under its canopy, and the signal box.
  [462, 74, 594, 90], [103, 56, 166, 62],
  // The loading doors with their hoists.
  [384, 154, 412, 160], [330, 108, 357, 114], [251, 108, 285, 114], [230, 573, 254, 579],
  // The clock tower, the front of the shed, and the girders beside the gates.
  [376, 500, 426, 506], [502, 416, 560, 421], [502, 504, 560, 509], [330, 264, 372, 294],
]

// Warm light behind a few windows, dim against the morning.
export const lamplight = 0x8a6d4c

// Where the glass is, for everything else that grows or hangs on a wall. (x, z)
// and y are the lower middle.
export interface Glazed { x: number, z: number, y: number, width: number, height: number, normal: readonly [number, number] }
export const glazed: Glazed[] = []

// Windows spread evenly along every front that has room for them, in two
// storeys where a house is tall enough.
export function openings(kit: Kit) {
  glazed.length = 0
  for (const { a, b, normal, low, high, ground, ceiling, mass } of faces) {
    const { building } = mass
    if (ceiling !== undefined || mass.ground || !building || ['parapet', 'bank', 'kerb'].includes(building)) continue
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), count = Math.max(1, Math.floor((length - .7) / 2.75))
    if (length < 1.75 || Math.max(...low) > Math.max(...ground) + 1.2) continue
    const f = new Frame(kit.fabric, ...a, normal), { chance } = choices(a[0] + normal[0], a[1] + normal[1])
    const top = Math.min(...high) - .8
    for (let i = 0; i < count; i++) {
      const u = length * (i + .5) / count, p = f.at(u, 0, .2), x = p.x / scale, z = p.z / scale
      if (clear.some(([x0, z0, x1, z1]) => x > x0 && x < x1 && z > z0 && z < z1)) continue
      const style = styleAt(p.x, p.z, Math.min(...low)), first = Math.max(...ground) + style.sill
      for (const [y, h] of [[first, 1.9], [first + 3, 1.6]] as const) {
        if (y + h > top) continue
        glazed.push({ x: p.x - normal[0] * .2, z: p.z - normal[1] * .2, y, width: 1.5, height: h, normal })
        window(kit, f, u, y, 1.16, h, {
          tint: style.frame, ring: style.ring, rows: h > 1.7 ? 3 : 2,
          ...(style.ringTint !== undefined && { ringTint: style.ringTint }),
          ...(chance(style === styles.embankment ? .05 : .1) && { lit: lamplight }),
        })
      }
    }
  }
}
