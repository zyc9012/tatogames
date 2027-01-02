import { block, made, turned, type Point, type Solid, type Surface } from './geometry.ts'

// The space a prop may fill: its middle on the ground, its size along its own
// X, up and along its own Z, and its turn.
export interface Spot {
  x: number
  y: number
  z: number
  w: number
  h: number
  d: number
  yaw: number
}

export function spotOf({ x0, z0, x1, z1, bottom, top, leaf }: Solid): Spot {
  const base = { y: bottom, h: top - bottom }
  if (!leaf) return { ...base, x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, yaw: 0 }
  const { x, z, ux, uz, width, halfDepth } = leaf
  return { ...base, x: x + ux * width / 2, z: z + uz * width / 2, w: width, d: 2 * halfDepth, yaw: -Math.atan2(uz, ux) }
}

export type Place = Pick<Spot, 'x' | 'y' | 'z' | 'yaw'>
export type Size = readonly [x: number, y: number, z: number]
// Two opposite corners in the frame of a prop.
export type Box = readonly [x0: number, x1: number, y0: number, y1: number, z0: number, z1: number]

export function build(surface: Surface, { x, y, z, yaw }: Place, [x0, x1, y0, y1, z0, z1]: Box, [sx, sy, sz]: Size = [1, 1, 1]): Solid {
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)]
  const [across, out] = [(x0 + x1) / 2 * sx, (z0 + z1) / 2 * sz]
  const [cx, cz] = [x + across * cos + out * sin, z - across * sin + out * cos]
  const [w, d] = [(x1 - x0) * sx, (z1 - z0) * sz]
  const [bottom, top] = [y + y0 * sy, y + y1 * sy]
  // A quarter turn needs no rotated box.
  if (Math.abs(sin) < 1e-6) return block(surface, cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, bottom, top)
  if (Math.abs(cos) < 1e-6) return block(surface, cx - d / 2, cz - w / 2, cx + d / 2, cz + w / 2, bottom, top)
  return turned(surface, cx, cz, w, d, -yaw, bottom, top)
}

export function slab({ w, d }: Spot, y0: number, y1: number, inset = 0): Box {
  return [inset - w / 2, w / 2 - inset, y0, y1, inset - d / 2, d / 2 - inset]
}

// Four square legs at the corners of a rectangle.
export function legs(w: number, d: number, height: number, size: number) {
  return [-1, 1].flatMap(u => [-1, 1].map((o): Box => {
    const [x, z] = [u * (w - size) / 2, o * (d - size) / 2]
    return [x - size / 2, x + size / 2, 0, height, z - size / 2, z + size / 2]
  }))
}

// Four bars, each an eighth of a turn from the last, make an octagon.
export function drum(at: Place, radius: number, y0: number, y1: number, surface: Surface = 'wall') {
  const [long, wide] = [radius * Math.cos(Math.PI / 8), radius * Math.sin(Math.PI / 8)]
  return [0, 1, 2, 3].map(i => build(surface, { ...at, yaw: at.yaw + i * Math.PI / 4 }, [-long, long, y0, y1, -wide, wide]))
}

// The solid parts of the kit's models in their own metres. One box stands for
// open shelves against a wall, and rungs and spindles are left out.
const models = {
  Armchair: [[-.36, .36, .56, .66, -.33, .32], [-.09, .09, .66, 1.46, -.36, -.29], [-.31, -.24, .66, 1.46, -.36, -.29],
    [.24, .31, .66, 1.46, -.36, -.29], [-.42, .42, 1.46, 1.6, -.39, -.29], [-.34, .34, .08, .18, .2, .28], ...legs(.68, .57, .56, .1)],
  Chair: [[-.27, .27, .39, .48, -.2, .29], [-.3, -.25, .5, .72, -.2, .19], [.25, .3, .5, .72, -.2, .19],
    [-.12, .12, .48, .74, -.26, -.19], [-.26, .26, .73, .87, -.3, -.2], ...legs(.61, .57, .39, .07)],
  Settle: [[-.58, .58, .5, .69, -.25, .25], [-.58, .58, .14, .24, -.23, .25], [-.58, -.52, 0, .5, -.23, .25], [.52, .58, 0, .5, -.23, .25],
    [-.58, .58, .69, .88, -.25, -.18]],
  Stool: [[-.3, .3, .44, .62, -.25, .25], ...legs(.52, .44, .44, .09)],
  Daybed: [[-.99, .99, .2, .58, -.36, .38], [.22, .85, .58, .77, -.24, .32], [-.97, .97, .58, 1, -.41, -.31]],
  Sideboard: [[-.59, .59, 0, 1.18, -.3, .28]],
  Commode: [[-2.2, 2.2, 1.77, 2, -.56, .57], [-1.71, 1.71, .72, 1.77, -.54, .54], [-1.71, -1.45, 0, .72, -.54, .54],
    [1.45, 1.71, 0, .72, -.54, .54]],
  Dresser: [[-.5, .5, 0, 1.19, -.36, .31], [-.5, .5, 1.19, 2.57, -.36, -.16]],
  Cabinet: [[-.62, .62, .1, 1.53, -.27, .26], [-.62, .62, 1.53, 2.86, -.27, -.04], [-.62, .62, 2.12, 2.21, -.04, .26]],
  Bookshelf: [[-.68, .68, 0, 2.06, -.29, .16]],
  Barrow: [...[-.19, -.1, .08, .18].map((x): Box => [x - .02, x + .02, .1, 1.08, -.11, -.07]),
    ...[-.19, .18].map((x): Box => [x - .02, x + .02, 1.08, 1.39, -.23, -.1])],
  Firepot: [[-.27, .27, 0, .85, -.27, .27]],
  Gas: [[-.17, .17, 0, .5, -.17, .17], [-.1, .1, .5, .63, -.1, .08]],
  Trough: [[-.45, .45, 0, .4, -.2, .2]],
  Chest: [[-.4, .4, 0, .34, -.2, .19]],
  Bucket: [[-.23, .23, 0, .33, -.23, .23]],
  Pot: [[-.09, .09, 0, .21, -.09, .09]],
  // Two boxes, one on the other.
  Carton: [[-.23, .23, 0, .66, -.21, .21]],
  Ginger: [[-.08, .08, 0, .2, -.08, .08]],
  Car: [[-.84, .84, .2, .95, -1.85, 1.65], [-.66, .66, .24, .95, -2.16, -1.85], [-.66, .66, .24, .95, 1.65, 2.05],
    [-.7, .7, .95, 1.1, -1.9, -1.5], [-.68, .68, .95, 1.37, -1.5, .5], [-.6, .6, .95, 1.14, .5, .78],
    [-.8, .8, 0, .2, -1.65, -1.1], [-.8, .8, 0, .2, .9, 1.45]],
  // The trunk of a tree leans more the higher it gets. A collar covers its bend,
  // which one could stand on. The boughs are out of reach.
  Stem: [[-.03, .12, 0, 1, -.08, .07], [-.03, .22, 1, 1.25, -.08, .19], [.09, .27, 1.25, 1.6, .06, .24]],
} satisfies Record<string, readonly Box[]>
export type ModelName = keyof typeof models
const metal = new Set<ModelName>(['Firepot', 'Gas', 'Barrow', 'Car'])
const fired = new Set<ModelName>(['Pot', 'Ginger'])

// A model from the kit, standing on its base.
export interface Model extends Point {
  name: ModelName
  yaw: number
  scale: number | Size
}

export function stand({ name, scale, ...at }: Model) {
  const size: Size = typeof scale === 'number' ? [scale, scale, scale] : scale
  return models[name].map(part => {
    const solid = build(metal.has(name) ? 'container' : fired.has(name) ? 'wall' : 'crate', at, part, size)
    return fired.has(name) ? made('clay', solid) : solid
  })
}

// The parts of a prop, made of the same as its outline. Without any, the
// outline is its body.
export function partsOf(outline: Solid, s: Spot, shapes: readonly (Box | Solid)[] | undefined): Solid[] {
  if (!shapes) return [outline]
  const solids = shapes.map(shape => 'surface' in shape ? shape : build(outline.surface, s, shape)), { made: material } = outline
  return material ? solids.map(solid => made(material, solid)) : solids
}
