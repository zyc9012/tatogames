import type { Solid } from '../geometry.ts'
import { cells } from './elevations.ts'
import { decks, galleries, rooms } from './layout.ts'
import { planSize, plot } from './plan.ts'

const step = 2
const size = planSize / step

// The lots are cut into hundreds of pieces that each hide little. Join them
// into a few large blocks for deciding what a wall keeps out of sight. Every
// block lies wholly inside the houses, so it never hides what can be seen.
export function bulk(): Solid[] {
  const top = new Float32Array(size * size)
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    let low = Infinity
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
      low = Math.min(low, cells[(z * step + j) * planSize + x * step + i]?.lot?.top ?? 0)
    }
    top[z * size + x] = low
  }

  const out: Solid[] = [...Object.values(rooms), ...Object.values(galleries), ...decks]
  for (const level of [7.2, 5.2]) {
    for (let n = 0; n < 60; n++) {
      const best = largest(top, level)
      if (best.area * step * step < 260) break
      const { x0, z0, x1, z1 } = best
      let height = Infinity
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
        height = Math.min(height, top[z * size + x]!)
        top[z * size + x] = 0
      }
      out.push(plot('building', x0 * step, z0 * step, x1 * step, z1 * step, -3, height))
    }
  }
  return out
}

// The largest rectangle of cells that all reach the level, from the heights
// of the columns above each row.
function largest(top: Float32Array, level: number) {
  const run = new Uint16Array(size + 1)
  const best = { area: 0, x0: 0, z0: 0, x1: 0, z1: 0 }
  const stack: number[] = []
  for (let z = 0; z < size; z++) {
    stack.length = 0
    for (let x = 0; x <= size; x++) {
      run[x] = x < size && top[z * size + x]! >= level ? run[x]! + 1 : 0
      while (stack.length && run[stack.at(-1)!]! >= run[x]!) {
        const tall = run[stack.pop()!]!
        const left = stack.length ? stack.at(-1)! + 1 : 0
        const area = tall * (x - left)
        if (area > best.area) Object.assign(best, { area, x0: left, x1: x, z0: z - tall + 1, z1: z + 1 })
      }
      stack.push(x)
    }
  }
  return best
}
