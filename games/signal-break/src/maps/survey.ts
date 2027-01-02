import type { Corner } from './geometry.ts'

// Plans are traced in whole units, with x to the east and z to the south.
export type Vertex = readonly [x: number, z: number]

export interface Plot {
  x0: number
  z0: number
  x1: number
  z1: number
}

// Cut an area into rectangles and right triangles, the only shapes that
// collisions know. A tile with a corner is the half on that side of its
// diagonal. Where a slanted side passes the end of another one it needs a
// vertex of its own, so that neighbours share whole units and leave no slits.
export function tile(area: readonly Vertex[]) {
  const rows = [...new Set(area.map(([, z]) => z))].sort((a, b) => a - b)
  const sides = area.map((a, i) => [a, area[(i + 1) % area.length]!] as const).filter(([a, b]) => a[1] !== b[1])
  const cross = ([[ax, az], [bx, bz]]: readonly [Vertex, Vertex], z: number) => ax + (bx - ax) * (z - az) / (bz - az)

  const tiles: (Plot & { corner?: Corner })[] = []
  for (let i = 1; i < rows.length; i++) {
    const z0 = rows[i - 1]!, z1 = rows[i]!, middle = (z0 + z1) / 2
    const crossed = sides.filter(([a, b]) => Math.min(a[1], b[1]) < middle && Math.max(a[1], b[1]) > middle)
      .sort((a, b) => cross(a, middle) - cross(b, middle))
    for (let k = 0; k < crossed.length; k += 2) {
      const [a0, a1, b0, b1] = [crossed[k]!, crossed[k + 1]!].flatMap(side => [cross(side, z0), cross(side, z1)]) as
        [number, number, number, number]
      const left = Math.max(a0, a1), right = Math.min(b0, b1)
      if (left > right || ![a0, a1, b0, b1].every(Number.isInteger)) {
        throw new Error(`Split the area at z ${z0} to ${z1}: x ${a0} to ${a1}, ${b0} to ${b1}`)
      }
      if (a0 !== a1) tiles.push({ x0: Math.min(a0, a1), z0, x1: left, z1, corner: a0 < a1 ? 'NE' : 'SE' })
      if (left < right) tiles.push({ x0: left, z0, x1: right, z1 })
      if (b0 !== b1) tiles.push({ x0: right, z0, x1: Math.max(b0, b1), z1, corner: b0 > b1 ? 'NW' : 'SW' })
    }
  }
  return tiles
}

// Every unit square that is not taken belongs to the first lot that covers
// it, so a building keeps one height however its street front is notched.
export function fill<Lot extends Plot>(lots: readonly Lot[], taken: readonly Plot[]) {
  const west = Math.min(...lots.map(l => l.x0)), north = Math.min(...lots.map(l => l.z0))
  const east = Math.max(...lots.map(l => l.x1)), south = Math.max(...lots.map(l => l.z1))
  const cells = Array.from({ length: south - north }, () => new Uint8Array(east - west))
  for (const { x0, z0, x1, z1 } of taken) {
    for (let z = Math.max(z0, north); z < Math.min(z1, south); z++)
      cells[z - north]!.fill(1, Math.max(0, x0 - west), Math.max(0, x1 - west))
  }

  const blocks: (Plot & { lot: Lot })[] = []
  for (const lot of lots) {
    for (let row = lot.z0; row < lot.z1; row++) {
      for (let col = lot.x0; col < lot.x1; col++) {
        if (cells[row - north]![col - west]) continue
        let right = col + 1
        while (right < lot.x1 && !cells[row - north]![right - west]) right++
        let below = row + 1
        while (below < lot.z1 && !cells[below - north]!.subarray(col - west, right - west).includes(1)) below++
        for (let z = row; z < below; z++) cells[z - north]!.fill(1, col - west, right - west)
        blocks.push({ x0: col, z0: row, x1: right, z1: below, lot })
      }
    }
  }
  return blocks
}
