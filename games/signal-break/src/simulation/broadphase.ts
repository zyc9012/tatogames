import type { Solid } from '../maps/geometry.ts'

export const squareSize = 2
// Each solid is filed under every square within this distance of it. That
// exceeds a body's radius plus one tick of travel, and the widest padded ray.
const margin = .6
const worthwhile = 128

// A map has a thousand solids, but a body or a bullet only meets a few. Lists
// keep the map's own order, so a search finds exactly what a full scan would.
export class Grid {
  readonly solids: readonly Solid[]
  readonly x: number
  readonly z: number
  readonly columns: number
  readonly rows: number
  readonly squares: Solid[][] = []
  readonly orders: number[][] = []
  // The last ray to test each solid, so a long wall is only tested once.
  readonly tested: Uint32Array
  readonly count: number
  ray = 0

  constructor(solids: readonly Solid[]) {
    this.solids = solids
    this.count = solids.length
    this.tested = new Uint32Array(this.count)
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
    for (const s of solids) {
      x0 = Math.min(x0, s.x0)
      z0 = Math.min(z0, s.z0)
      x1 = Math.max(x1, s.x1)
      z1 = Math.max(z1, s.z1)
    }
    this.x = x0 - margin
    this.z = z0 - margin
    this.columns = Math.floor((x1 + margin - this.x) / squareSize) + 1
    this.rows = Math.floor((z1 + margin - this.z) / squareSize) + 1
    for (let i = 0; i < this.columns * this.rows; i++) {
      this.squares.push([])
      this.orders.push([])
    }
    solids.forEach((s, order) => {
      const right = this.column(s.x1 + margin), below = this.row(s.z1 + margin)
      for (let row = this.row(s.z0 - margin); row <= below; row++) {
        for (let column = this.column(s.x0 - margin); column <= right; column++) {
          this.squares[row * this.columns + column]!.push(s)
          this.orders[row * this.columns + column]!.push(order)
        }
      }
    })
  }

  column(x: number) { return Math.floor((x - this.x) / squareSize) }
  row(z: number) { return Math.floor((z - this.z) / squareSize) }
}

const grids = new WeakMap<readonly Solid[], Grid>()

export function gridOf(world: readonly Solid[]) {
  if (world.length < worthwhile) return
  let grid = grids.get(world)
  if (grid?.count !== world.length) {
    grid = new Grid(world)
    grids.set(world, grid)
  }
  return grid
}

const depths = new WeakMap<readonly Solid[], number>()

// Whatever gets lower than this has fallen off the map.
export function depthOf(world: readonly Solid[]) {
  let depth = depths.get(world)
  if (depth === undefined) {
    depth = world.reduce((lowest, { bottom }) => Math.min(lowest, bottom), -5)
    depths.set(world, depth)
  }
  return depth
}

const nothing: readonly Solid[] = []

// Everything that can touch a body standing at a point.
export function around(world: readonly Solid[], x: number, z: number): readonly Solid[] {
  const grid = gridOf(world)
  if (!grid) return world
  const column = grid.column(x), row = grid.row(z)
  if (column < 0 || row < 0 || column >= grid.columns || row >= grid.rows) return nothing
  return grid.squares[row * grid.columns + column]!
}
