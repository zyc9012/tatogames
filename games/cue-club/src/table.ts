// Metres, with the origin at the centre of the cloth. The break travels along -Z.
export const halfWidth = 0.635
export const halfLength = 1.27
export const radius = 0.05715 / 2
export const headSpot = halfLength / 2
export const railHeight = 0.05
export const cueClearance = railHeight + 0.01

export interface Point {
  x: number
  z: number
}

export const pockets = [-1, 1].flatMap(side =>
  [-1, 0, 1].map(end => ({
    x: side * (halfWidth + (end ? 0.022 : 0.032)),
    z: end * (halfLength + 0.022),
    lip: end ? 0.062 : 0.059,
    drop: end ? 0.054 : 0.047,
  })))

// Each nose and both angled facings form one continuous profile. Rendering
// and collision detection use the same six profiles, not a closed rectangle.
export const cushions: Point[][] = []

for (const end of [-1, 1]) {
  const z = end * halfLength
  const edge = halfWidth - 0.082

  cushions.push([
    { x: -edge - 0.041, z: z + end * 0.054 },
    { x: -edge, z },
    { x: edge, z },
    { x: edge + 0.041, z: z + end * 0.054 },
  ])

  for (const side of [-1, 1]) {
    const x = side * halfWidth

    cushions.push([
      { x: x + side * 0.054, z: end * 0.046 },
      { x, z: end * 0.064 },
      { x, z: z - end * 0.082 },
      { x: x + side * 0.054, z: z - end * 0.041 },
    ])
  }
}

export const rails = cushions.flatMap(points => points.slice(1).map((b, i) => {
  const a = points[i]!
  const length = Math.hypot(b.x - a.x, b.z - a.z)
  const tx = (b.x - a.x) / length
  const tz = (b.z - a.z) / length

  return { a, b, tx, tz, length }
}))

export function closestPoint(point: Point, rail: typeof rails[number]): Point {
  const { a, tx, tz, length } = rail
  const projection = (point.x - a.x) * tx + (point.z - a.z) * tz
  const along = Math.max(0, Math.min(length, projection))

  return { x: a.x + tx * along, z: a.z + tz * along }
}

export function railDistance(point: Point) {
  let distance = Infinity
  for (const rail of rails) {
    const { x, z } = closestPoint(point, rail)
    distance = Math.min(distance, Math.hypot(point.x - x, point.z - z))
  }

  return distance
}

export function onCloth(point: Point) {
  const distance = (other: Point) => Math.hypot(point.x - other.x, point.z - other.z)

  // A ball may rest on a pocket shelf beyond the straight cushion noses.
  return Math.abs(point.x) <= halfWidth + 0.022 && Math.abs(point.z) <= halfLength + 0.022 &&
    pockets.every(p => distance(p) > p.drop) && railDistance(point) >= radius - 1e-9
}

export function clamp(value: number, limit: number) {
  return Math.max(-limit, Math.min(limit, value))
}
