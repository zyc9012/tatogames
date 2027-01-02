export interface Point {
  x: number
  y: number
  z: number
}

// A beam has gaps around it: it stops bullets, but hides nothing behind it.
export type Surface = 'paving' | 'building' | 'wall' | 'deck' | 'beam' | 'step' | 'gate' | 'crate' | 'container' | 'rail'
export type Corner = 'NW' | 'NE' | 'SW' | 'SE'

// What a solid is made of decides how much of a bullet gets through it, and how
// a hit looks and sounds. Wood is boards and boxes, timber grew as thick as it
// is. Tubs and barrels are full, so nothing comes out of them again.
export type Material = 'concrete' | 'brick' | 'stone' | 'clay' | 'sand' | 'glass' | 'wood' | 'timber' | 'tub' | 'sheet' | 'iron' | 'barrel'

const usual: Record<Surface, Material> = {
  paving: 'concrete', step: 'concrete', deck: 'concrete', building: 'brick', wall: 'brick', crate: 'wood',
  container: 'sheet', gate: 'sheet', beam: 'iron', rail: 'iron',
}

export function materialOf({ surface, made }: Pick<Solid, 'surface' | 'made'>) {
  return made ?? usual[surface]
}

export function impactMaterial(solid: Pick<Solid, 'surface' | 'made'>) {
  switch (materialOf(solid)) {
    case 'wood': case 'timber': case 'tub': return 'wood'
    case 'sheet': case 'iron': case 'barrel': return 'metal'
    default: return 'stone'
  }
}

// Local U runs from the hinge to the free edge; V is perpendicular to it.
export interface Leaf {
  x: number
  z: number
  ux: number
  uz: number
  width: number
  halfDepth: number
}

// Metres, with east along X, up along Y and south along Z. A sloped solid
// has a horizontal bottom and a single inclined top shared by sight and feet.
export interface Solid {
  x0: number
  z0: number
  x1: number
  z1: number
  bottom: number
  top: number
  dx: number
  dz: number
  surface: Surface
  // Unless it is what such a surface usually is made of.
  made?: Material
  diagonal?: { x: number, z: number, limit: number }
  leaf?: Leaf
  // Bars that stop bodies, but neither shots nor sight.
  open?: true
  // A roof or a high wall. To a body it has no top: nobody gets onto it.
  shut?: true
  // The side a ladder is climbed from, along one axis.
  facing?: { x: number, z: number }
}

export function block(surface: Surface, x0: number, z0: number, x1: number, z1: number, bottom: number, top: number): Solid {
  return { x0, z0, x1, z1, bottom, top, surface, dx: 0, dz: 0 }
}

export function made(material: Material, solid: Solid): Solid {
  return { ...solid, made: material }
}

// The rungs of a ladder, whose top is level with the floor that it leads to.
export function ladder(x: number, z: number, facing: { x: number, z: number }, bottom: number, top: number): Solid {
  const across = .25, deep = .03
  const [u, v] = facing.x ? [deep, across] : [across, deep]
  return { ...block('rail', x - u, z - v, x + u, z + v, bottom, top), open: true, facing }
}

// Its rungs are this far apart, so that they divide it evenly.
export function rungs({ bottom, top }: Solid) {
  const count = Math.round((top - bottom) / .28)
  return { count, gap: (top - bottom) / count }
}

export function topAt(solid: Solid, x: number, z: number) {
  return solid.top + solid.dx * (x - solid.x0) + solid.dz * (z - solid.z0)
}

// An upright board from one point to another, for door leaves and turned crates.
export function board(surface: Surface, x: number, z: number, endX: number, endZ: number, thickness: number,
  bottom: number, top: number): Solid {
  const width = Math.hypot(endX - x, endZ - z)
  const ux = (endX - x) / width
  const uz = (endZ - z) / width
  const halfDepth = thickness / 2
  const padX = Math.abs(uz) * halfDepth
  const padZ = Math.abs(ux) * halfDepth
  const bounds = block(surface, Math.min(x, endX) - padX, Math.min(z, endZ) - padZ,
    Math.max(x, endX) + padX, Math.max(z, endZ) + padZ, bottom, top)
  return { ...bounds, leaf: { x, z, ux, uz, width, halfDepth } }
}

export function doorLeaf(x: number, z: number, endX: number, endZ: number, thickness: number, bottom: number, top: number) {
  return board('gate', x, z, endX, endZ, thickness, bottom, top)
}

// Width runs along the heading, which turns from east towards south.
export function turned(surface: Surface, x: number, z: number, width: number, depth: number, heading: number,
  bottom: number, top: number) {
  const u = Math.cos(heading) * width / 2
  const v = Math.sin(heading) * width / 2
  return board(surface, x - u, z - v, x + u, z + v, depth, bottom, top)
}

export function leafCoordinates(leaf: Leaf, x: number, z: number) {
  const dx = x - leaf.x
  const dz = z - leaf.z
  return { u: dx * leaf.ux + dz * leaf.uz, v: dz * leaf.ux - dx * leaf.uz }
}

function leafPoint(leaf: Leaf, u: number, v: number): [number, number] {
  return [leaf.x + u * leaf.ux - v * leaf.uz, leaf.z + u * leaf.uz + v * leaf.ux]
}

// Split a rectangular plot into two right triangles. The normal points
// out of the retained half; all coordinates and distances stay in metres.
export function split(plot: Solid, corner: Corner) {
  const { x0, z0, x1, z1 } = plot
  const length = Math.hypot(x1 - x0, z1 - z0)
  const x = (corner[1] === 'W' ? 1 : -1) * (z1 - z0) / length
  const z = (corner[0] === 'N' ? 1 : -1) * (x1 - x0) / length
  const limit = (x * (x0 + x1) + z * (z0 + z1)) / 2
  return [
    { ...plot, diagonal: { x, z, limit } },
    { ...plot, diagonal: { x: -x, z: -z, limit: -limit } },
  ] as const
}

export type Box = Pick<Solid, 'x0' | 'z0' | 'x1' | 'z1' | 'bottom' | 'top'>

// Cut a box out of an upright block and return what is left around it.
export function carve(s: Solid, hole: Box) {
  const [x0, x1] = [Math.max(s.x0, hole.x0), Math.min(s.x1, hole.x1)]
  const [z0, z1] = [Math.max(s.z0, hole.z0), Math.min(s.z1, hole.z1)]
  const [bottom, top] = [Math.max(s.bottom, hole.bottom), Math.min(s.top, hole.top)]
  if (x0 >= x1 || z0 >= z1 || bottom >= top) return [s]
  return [
    { ...s, x1: x0 }, { ...s, x0: x1 }, { ...s, x0, x1, z1: z0 }, { ...s, x0, x1, z0: z1 },
    { ...s, x0, x1, z0, z1, top: bottom }, { ...s, x0, x1, z0, z1, bottom: top },
  ].filter(p => p.x0 < p.x1 && p.z0 < p.z1 && p.bottom < p.top)
}

export function footprint({ x0, z0, x1, z1, diagonal, leaf }: Solid) {
  if (leaf) {
    const { width, halfDepth } = leaf
    return [
      leafPoint(leaf, 0, halfDepth), leafPoint(leaf, width, halfDepth),
      leafPoint(leaf, width, -halfDepth), leafPoint(leaf, 0, -halfDepth),
    ]
  }
  const points: [number, number][] = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]
  return diagonal ? points.filter(([x, z]) => x * diagonal.x + z * diagonal.z <= diagonal.limit + 1e-8) : points
}

// Corners of a convex area in map coordinates, clockwise as seen on the map.
export type Outline = readonly (readonly [x: number, z: number])[]

// The foremost edge of a step, straight across its stair.
export function edge({ x0, z0, x1, z1 }: Solid): Outline {
  return x1 - x0 < z1 - z0 ? [[x0, z0], [x0, z1]] : [[x0, z0], [x1, z0]]
}

export function inside(area: Outline, { x, z }: Point) {
  return area.every(([ax, az], i) => {
    const [bx, bz] = area[(i + 1) % area.length]!
    return (bx - ax) * (z - az) >= (bz - az) * (x - ax)
  })
}

// The same for an area that may also have hollow corners.
export function within(area: Outline, { x, z }: Point) {
  let odd = false
  for (const [i, [ax, az]] of area.entries()) {
    const [bx, bz] = area[(i + 1) % area.length]!
    if (az > z !== bz > z && x < ax + (bx - ax) * (z - az) / (bz - az)) odd = !odd
  }
  return odd
}

export function closestPoint(s: Solid, x: number, z: number) {
  if (s.leaf) {
    const { u, v } = leafCoordinates(s.leaf, x, z)
    const { width, halfDepth } = s.leaf
    const [px, pz] = leafPoint(s.leaf, Math.max(0, Math.min(width, u)), Math.max(-halfDepth, Math.min(halfDepth, v)))
    return { x: px, z: pz }
  }

  const px = Math.max(s.x0, Math.min(s.x1, x))
  const pz = Math.max(s.z0, Math.min(s.z1, z))
  const d = s.diagonal
  if (!d || px * d.x + pz * d.z <= d.limit) return { x: px, z: pz }

  const distance = x * d.x + z * d.z - d.limit
  return {
    x: Math.max(s.x0, Math.min(s.x1, x - d.x * distance)),
    z: Math.max(s.z0, Math.min(s.z1, z - d.z * distance)),
  }
}
