import { build, drum, legs, partsOf, slab, spotOf, stand, type Box, type Spot } from '../bodies.ts'
import type { Solid } from '../geometry.ts'
import type { Prop, PropKind } from './layout.ts'

// Players and bullets meet what is drawn, not the outline on the map. The
// drawings in goods.ts take the dimensions that both need from here.

// The runner of a turbine on two timbers. Blades lead inwards to a hub, between
// a band below and a crown above, given as shares of its height.
export const runner = { radius: 1.1, skid: .13, band: .48, crown: .93, blades: 13, turn: .3 }
function wheel(s: Spot): (Box | Solid)[] {
  const { radius: r, skid, blades } = runner
  const [low, high] = [runner.band, runner.crown].map(share => skid + (s.h - skid) * share) as [number, number]
  const yaw = s.yaw + runner.turn, [cos, sin] = [Math.cos(yaw), Math.sin(yaw)]
  return [
    ...[-1, 1].map((side): Box => [-s.w / 2 + .1, s.w / 2 - .1, 0, skid, side * .55 - .11, side * .55 + .11]),
    ...drum(s, r, skid, low, 'container'), ...drum(s, r * .7, low, high, 'container'), ...drum(s, r, high, s.h, 'container'),
    ...Array.from({ length: blades }, (_, i) => {
      const from = 2 * Math.PI * i / blades
      const [[x0, z0], [x1, z1]] = [[.98, .12], [.7, .55]].map(([out, on]) =>
        [r * out! * Math.cos(from + on!), r * out! * Math.sin(from + on!)] as const) as [Edge, Edge]
      const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2], half = Math.hypot(x1 - x0, z1 - z0) / 2
      return build('container', { x: s.x + x * cos + z * sin, y: s.y, z: s.z - x * sin + z * cos, yaw: yaw - Math.atan2(z1 - z0, x1 - x0) },
        [-half, half, low, high, -.02, .02])
    }),
  ]
}
type Edge = readonly [x: number, z: number]

// A pipe lies open on its rim, so that one can see and shoot through it. The
// slice at its middle reaches higher than a jump, or its shoulders would be
// steps to the top.
export const wall = .13
function ring({ h, d }: Spot): Box[] {
  const cuts = [0, .04, .09, .18, .27, .36, .7, .78, .85, .92, .96, 1], r = h / 2
  return cuts.slice(1).map((cut, i) => {
    const [y0, y1] = [h * cuts[i]!, h * cut], up = y0 < r && y1 > r ? 0 : (y0 + y1) / 2 - r
    const chord = (radius: number) => Math.sqrt(Math.max(0, radius * radius - up * up))
    const [outer, inner] = [chord(r), chord(r - wall)]
    return inner ? [[-outer, -inner, y0, y1, -d / 2, d / 2], [inner, outer, y0, y1, -d / 2, d / 2]] as Box[] :
      [[-outer, outer, y0, y1, -d / 2, d / 2] as Box]
  }).flat()
}

// Porcelain insulators stand on a pallet, as many as its outline holds.
export const insulator = { radius: .21, pallet: .12 }
export function insulators({ w, d }: Spot) {
  const [across, deep] = [w, d].map(n => Math.max(1, Math.floor(n / .5))) as [number, number]
  return Array.from({ length: across * deep }, (_, i) =>
    [((i % across + .5) / across - .5) * w, ((Math.floor(i / across) + .5) / deep - .5) * d] as const)
}

// Heights of the parts of a two-storey bed.
export const bunk = { low: [.36, .5], high: [1.26, 1.4], cover: .015, top: 1.7, post: .05 } as const
// The set stands on a cupboard. It leaves no rim that one could climb onto.
export const television = { cupboard: .62, inset: .015 }

const bodies: Partial<Record<PropKind, (s: Spot) => readonly (Box | Solid)[]>> = {
  runner: wheel,
  drum: s => drum(s, s.w * .5, 0, s.h, 'container'),
  segment: ring,
  pots: s => [slab(s, 0, insulator.pallet), ...insulators(s).flatMap(([u, o]) => drum({
    x: s.x + u * Math.cos(s.yaw) + o * Math.sin(s.yaw), y: s.y, z: s.z - u * Math.sin(s.yaw) + o * Math.cos(s.yaw), yaw: s.yaw,
  }, insulator.radius * .84, insulator.pallet, s.h))],
  sleepers: s => [slab(s, 0, s.h, .02)],
  van: () => [],
  chair: () => [],
  transformer: s => [slab(s, 0, .26, 0), [-1.05, 1.05, .26, 1.88, -.58, .58], [-1, 1, .46, 1.72, -.96, .96],
    [-1.13, 1.13, 1.88, 1.98, -.66, .66],
    [-1.12, -.72, s.h - .06, s.h + .46, -.8, .8], [-1.18, -.66, s.h + .09, s.h + .31, -.8, .8]],
  kiosk: s => [slab(s, 0, s.h - .2, .06), slab(s, s.h - .2, s.h)],
  // The desk of a console slopes towards whoever stands at it.
  console: s => [slab(s, 0, s.h * .8), [-s.w / 2, s.w / 2, s.h * .8, s.h, -s.d / 2, 0]],
  table: s => [slab(s, s.h - .06, s.h), ...legs(s.w - .1, s.d - .1, s.h - .06, .07)],
  steamers: s => drum(s, s.w / 2, 0, s.h, 'crate'),
  tub: s => drum(s, s.w / 2, 0, s.h),
  riser: s => drum(s, s.w / 2, 0, s.h, 'container'),
  bench: s => [slab(s, s.h - .08, s.h), slab(s, 0, s.h - .08, .04)],
  bunk: s => [...[bunk.low, bunk.high].map(([y0, y1]) => slab(s, y0, y1 + bunk.cover)), ...legs(s.w, s.d, bunk.top, bunk.post)],
}

export function bodyOf({ kind, solid, models = [] }: Prop): Solid[] {
  const s = spotOf(solid)
  return [...partsOf(solid, s, bodies[kind]?.(s)), ...models.flatMap(stand)]
}
