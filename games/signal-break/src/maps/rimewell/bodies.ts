import { drum, legs, partsOf, slab, spotOf, stand, type Box, type Spot } from '../bodies.ts'
import type { Solid } from '../geometry.ts'
import type { Prop, PropKind } from './layout.ts'

// Players and bullets meet what is drawn, not the outline on the map.
const bodies: Partial<Record<PropKind, (s: Spot) => readonly (Box | Solid)[]>> = {
  drum: s => drum(s, s.w * .5, 0, s.h, 'container'),
  vat: s => drum(s, s.w * .5, 0, s.h, 'crate'),
  tun: s => drum(s, s.w * .5, 0, s.h, 'crate'),
  tank: s => drum(s, s.w * .5, 0, s.h, 'container'),
  // A flat bed on wheels: one can see and shoot below it.
  trailer: s => [slab(s, s.h - .32, s.h), [-s.w / 2 + .5, -s.w / 2 + 1.5, 0, s.h - .32, -s.d / 2 + .1, s.d / 2 - .1],
    [s.w / 2 - 2.6, s.w / 2 - .6, 0, s.h - .32, -s.d / 2 + .1, s.d / 2 - .1]],
  // The frame, the drum with its rope and the motor beside it.
  winch: s => [slab(s, 0, .3), ...roller(-1.12, .6, .56, 1.04), ...roller(.68, 1.52, .35, .68)],
  // A pump with its riser, and the motor on the same bed.
  engine: s => [slab(s, 0, .22), ...roller(-1.12, -.5, .4, .66), [-.86, -.58, 1.05, s.h, -.14, .14], ...roller(.22, 1.2, .35, .66)],
  bench: s => [slab(s, s.h - .07, s.h), ...legs(s.w - .1, s.d - .06, s.h - .07, .07)],
  truck: s => stand({ name: 'Barrow', x: s.x, y: s.y, z: s.z, yaw: Math.PI / 2, scale: 1 }),
  // A tub on rails, narrower at its foot.
  tub: s => [slab(s, 1.1, s.h, .06), slab(s, .75, 1.1, .13), slab(s, .44, .75, .2), slab(s, 0, .44, .4)],
}

// A drum lying along X, as three slabs whose corners reach its rim.
function roller(x0: number, x1: number, radius: number, axle: number): Box[] {
  return ([[-1, -.62, .62], [-.62, .62, .92], [.62, 1, .62]] as const).map(([low, high, wide]) =>
    [x0, x1, axle + low * radius, axle + high * radius, -wide * radius, wide * radius])
}

// What stands on a round base, which its outline does not show.
export const plump: ReadonlySet<PropKind> = new Set<PropKind>(['drum', 'vat', 'tun', 'tank'])

export function bodyOf({ kind, solid }: Prop): Solid[] {
  const s = spotOf(solid)
  return partsOf(solid, s, bodies[kind]?.(s))
}
