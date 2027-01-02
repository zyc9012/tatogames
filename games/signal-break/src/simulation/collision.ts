import { closestPoint, leafCoordinates, topAt, type Point, type Solid } from '../maps/geometry.ts'
import { around, gridOf, squareSize, type Grid } from './broadphase.ts'

export const radius = .33
const epsilon = .00001

export function clamp(value: number, low: number, high: number) {
  return Math.max(low, Math.min(high, value))
}

// Feet follow the incline under the centre, including at seams where only
// part of the player's footprint is still over the previous surface.
export function surfaceAt(s: Solid, p: Point, clearance = radius) {
  if (p.x < s.x0 - clearance || p.x > s.x1 + clearance || p.z < s.z0 - clearance || p.z > s.z1 + clearance) return -Infinity
  const { x, z } = closestPoint(s, p.x, p.z)
  return (x - p.x) ** 2 + (z - p.z) ** 2 < clearance ** 2 - epsilon ? topAt(s, x, z) : -Infinity
}

// The same for a body, which nothing shut ever carries.
function footingAt(s: Solid, p: Point) {
  const y = surfaceAt(s, p)
  return s.shut && y > -Infinity ? Infinity : y
}

export function floorAt(world: readonly Solid[], p: Point, step: number) {
  let floor = -Infinity
  for (const s of around(world, p.x, p.z)) {
    const y = footingAt(s, p)
    if (y <= p.y + step + epsilon) floor = Math.max(floor, y)
  }
  return floor
}

// Stairs are treads on a smooth bed. A body on them, or on a ramp, is seen to
// follow the slope below its middle and not the floor that its edge touches.
export function slopeAt(world: readonly Solid[], p: Point) {
  let bed: Solid | undefined
  let y = -Infinity
  let treads = false
  for (const s of around(world, p.x, p.z)) {
    const step = s.surface === 'step'
    const top = surfaceAt(s, p, step ? radius : .01)
    if (top > p.y + epsilon) continue
    if (step) treads ||= top > p.y - epsilon
    else if (top > y) {
      y = top
      bed = s
    }
  }
  if (!bed || !(treads || bed.dx || bed.dz)) return undefined
  // Up to three treads, or the end of a ramp, but not the top of a crate
  // that stands on it.
  const drop = treads ? .6 : radius * Math.hypot(bed.dx, bed.dz) + .01
  return p.y - y > drop ? undefined : { y, dx: bed.dx, dz: bed.dz }
}

// Whether a point lies within something that stops a ray.
export function filled(world: readonly Solid[], p: Point) {
  for (const s of around(world, p.x, p.z)) if (!s.open && s.bottom < p.y && surfaceAt(s, p, .005) > p.y) return true
  return false
}

export function ceilingAt(world: readonly Solid[], p: Point) {
  let ceiling = Infinity
  for (const s of around(world, p.x, p.z)) {
    if (s.bottom > p.y + epsilon && footingAt(s, p) > p.y) ceiling = Math.min(ceiling, s.bottom)
  }
  return ceiling
}

// A tick travels less than a radius. Project the circle out along the actual
// contact normal, including when a bevel redirects it against a second wall.
export function slide(world: readonly Solid[], p: Point, dx: number, dz: number, height: number, step: number) {
  if (!dx && !dz) return
  const { x, z } = p
  p.x += dx
  p.z += dz
  const rampStep = step || Math.hypot(dx, dz)
  const near = around(world, x, z)

  for (let pass = 0; pass < 3; pass++) {
    let adjusted = false
    for (const s of near) {
      // The uphill seam is floor even on the tick a jump begins.
      const rise = s.dx || s.dz ? rampStep : step
      if (s.bottom >= p.y + height - epsilon || footingAt(s, p) <= p.y + rise + epsilon) continue

      // Use the tangent at the start of the tick. Projecting radially out
      // from the end position can add speed as the player rounds a corner.
      const q = closestPoint(s, x, z)
      const nx = x - q.x
      const nz = z - q.z
      const distance = Math.hypot(nx, nz)
      if (distance < epsilon) continue
      const inward = ((x - p.x) * nx + (z - p.z) * nz) / distance
      const blocked = inward - Math.max(0, distance - radius)
      if (blocked <= 0) continue
      p.x += nx * blocked / distance
      p.z += nz * blocked / distance
      adjusted = true
    }
    if (!adjusted) return
  }
  // In a tight wedge, keep the last clear position rather than clipping
  // into whichever obstacle happened to be resolved first.
  p.x = x
  p.z = z
}

export interface Contact {
  distance: number
  normal: Point
  solid: Solid
}

// Rays run thousands of times a second. The current solid's entry and exit
// and the nearest contact so far live here instead of in closures.
let enter = 0, exit = 0
let faceX = 0, faceY = 0, faceZ = 0
let nearest = Infinity
let owner = -1
let hitX = 0, hitY = 0, hitZ = 0

function cut(x: number, y: number, z: number, gap: number, dir: Point, padding: number) {
  if (padding) gap += padding * Math.sqrt(x * x + y * y + z * z)
  const approach = x * dir.x + y * dir.y + z * dir.z
  if (approach === 0) return gap >= 0
  const t = gap / approach
  if (approach > 0) exit = Math.min(exit, t)
  else if (t > enter) {
    enter = t
    faceX = x
    faceY = y
    faceZ = z
  }
  return exit > enter
}

function test(s: Solid, order: number, eye: Point, dir: Point, padding: number, limit: number) {
  if (s.open) return
  enter = 0
  exit = Infinity
  if (s.leaf) {
    const { ux, uz, width, halfDepth } = s.leaf
    const { u, v } = leafCoordinates(s.leaf, eye.x, eye.z)
    if (!cut(-ux, 0, -uz, u, dir, padding) || !cut(ux, 0, uz, width - u, dir, padding) ||
      !cut(uz, 0, -ux, halfDepth + v, dir, padding) || !cut(-uz, 0, ux, halfDepth - v, dir, padding)) return
  } else {
    const d = s.diagonal
    if (!cut(-1, 0, 0, eye.x - s.x0, dir, padding) || !cut(1, 0, 0, s.x1 - eye.x, dir, padding) ||
      !cut(0, 0, -1, eye.z - s.z0, dir, padding) || !cut(0, 0, 1, s.z1 - eye.z, dir, padding) ||
      (d && !cut(d.x, 0, d.z, d.limit - d.x * eye.x - d.z * eye.z, dir, padding))) return
  }
  if (enter > nearest || !cut(0, -1, 0, eye.y - s.bottom, dir, padding) ||
    !cut(-s.dx, 1, -s.dz, topAt(s, eye.x, eye.z) - eye.y, dir, padding)) return

  // A ray from inside a solid never enters it. Of two flush faces, the one
  // listed first wins, whichever square they were found in.
  if (!enter || enter > limit || enter > nearest || (enter === nearest && order > owner)) return
  nearest = enter
  owner = order
  hitX = faceX
  hitY = faceY
  hitZ = faceZ
}

// Follow the ray from square to square until something is hit before the next.
function traverse(grid: Grid, eye: Point, dir: Point, padding: number, limit: number) {
  const { columns, rows, squares, orders, tested } = grid
  let column = grid.column(eye.x), row = grid.row(eye.z)
  const ray = ++grid.ray
  const east = Math.sign(dir.x), south = Math.sign(dir.z)
  const acrossX = Math.abs(squareSize / dir.x), acrossZ = Math.abs(squareSize / dir.z)
  let nextX = east ? (grid.x + (column + Number(east > 0)) * squareSize - eye.x) / dir.x : Infinity
  let nextZ = south ? (grid.z + (row + Number(south > 0)) * squareSize - eye.z) / dir.z : Infinity
  while (column >= 0 && row >= 0 && column < columns && row < rows) {
    const square = squares[row * columns + column]!
    const order = orders[row * columns + column]!
    for (let i = 0; i < square.length; i++) {
      const id = order[i]!
      if (tested[id] === ray) continue
      tested[id] = ray
      test(square[i]!, id, eye, dir, padding, limit)
    }
    const reached = Math.min(nextX, nextZ)
    if (nearest <= reached || reached >= limit) return
    if (nextX < nextZ) {
      column += east
      nextX += acrossX
    } else {
      row += south
      nextZ += acrossZ
    }
  }
}

// Distance is the ray parameter: metres for unit directions, seconds for
// velocities. A projectile expands the planes, including non-unit ramp normals.
export function trace(world: readonly Solid[], eye: Point, dir: Point, padding = 0, limit = Infinity): Contact | undefined {
  nearest = Infinity
  owner = -1
  const grid = gridOf(world)
  const column = grid ? grid.column(eye.x) : -1, row = grid ? grid.row(eye.z) : -1
  if (grid && column >= 0 && row >= 0 && column < grid.columns && row < grid.rows) traverse(grid, eye, dir, padding, limit)
  else for (let i = 0; i < world.length; i++) test(world[i]!, i, eye, dir, padding, limit)
  if (owner < 0) return undefined
  return { distance: nearest, normal: { x: hitX, y: hitY, z: hitZ }, solid: world[owner]! }
}
