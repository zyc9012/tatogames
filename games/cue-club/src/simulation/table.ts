// Metres, with the origin at the centre of the cloth. The break travels along -Z.
export const halfWidth = 0.635
export const halfLength = 1.27
export const radius = 0.05715 / 2
export const headSpot = halfLength / 2
export const railBack = 0.052

export interface Point {
  x: number
  z: number
}

function buildTable(halfWidth: number, halfLength: number, radius: number, snooker: boolean) {
  const corner = snooker ? 0.018 : 0.022
  const sideOffset = snooker ? 0.026 : 0.032
  const railHeight = snooker ? 0.045 : 0.05
  const pockets = [-1, 1].flatMap(side =>
    [-1, 0, 1].map(end => ({
      x: side * (halfWidth + (end ? corner : sideOffset)),
      z: end * (halfLength + corner),
      lip: snooker ? (end ? 0.051 : 0.049) : (end ? 0.062 : 0.059),
      drop: snooker ? (end ? 0.044 : 0.039) : (end ? 0.054 : 0.047),
    })))

  // A snooker jaw curves away from the straight nose. The same segments
  // define the visible cushion, cue clearance, legal placements and rebounds.
  function jaw(a: Point, b: Point, long: boolean) {
    if (!snooker) return [a, b]
    const points = []
    for (let i = 0; i <= 6; i++) {
      const t = i / 6
      const along = t * (2 - t)
      points.push({
        x: a.x + (b.x - a.x) * (long ? t * t : along),
        z: a.z + (b.z - a.z) * (long ? along : t * t),
      })
    }
    return points
  }

  const cushions: Point[][] = []
  for (const end of [-1, 1]) {
    const z = end * halfLength
    const gap = snooker ? 0.077 : 0.082
    const edge = halfWidth - gap
    const throat = snooker ? 0.042 : 0.041

    cushions.push([
      ...jaw({ x: -edge, z }, { x: -halfWidth + throat, z: z + end * 0.054 }, false).reverse(),
      ...jaw({ x: edge, z }, { x: halfWidth - throat, z: z + end * 0.054 }, false),
    ])

    for (const side of [-1, 1]) {
      const x = side * halfWidth
      const back = x + side * 0.054

      cushions.push([
        ...jaw({ x, z: end * 0.064 }, { x: back, z: end * (snooker ? 0.041 : 0.046) }, true).reverse(),
        ...jaw({ x, z: z - end * gap }, { x: back, z: z - end * throat }, true),
      ])
    }
  }

  const rails = cushions.flatMap(points => points.slice(1).map((b, i) => {
    const a = points[i]!
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    const tx = (b.x - a.x) / length
    const tz = (b.z - a.z) / length

    return { a, b, tx, tz, length, jaw: i !== points.length / 2 - 1 }
  }))

  return {
    halfWidth, halfLength, radius, snooker, railHeight, pockets, cushions, rails,
    cueClearance: railHeight + 0.01, shelf: corner,
  }
}

export type Table = ReturnType<typeof buildTable>
export const poolTable = buildTable(halfWidth, halfLength, radius, false)
export const { pockets } = poolTable
export const snookerTable = buildTable(1.778 / 2, 3.569 / 2, 0.0525 / 2, true)
export const baulk = snookerTable.halfLength - 0.737
export const dRadius = 0.292

export function inD(point: Point) {
  return point.z >= baulk - 1e-9 && Math.hypot(point.x, point.z - baulk) <= dRadius + 1e-9
}

export function closestPoint(point: Point, rail: Table['rails'][number]): Point {
  const { a, tx, tz, length } = rail
  const projection = (point.x - a.x) * tx + (point.z - a.z) * tz
  const along = Math.max(0, Math.min(length, projection))

  return { x: a.x + tx * along, z: a.z + tz * along }
}

function railDistance(point: Point, table: Table) {
  let distance = Infinity
  for (const rail of table.rails) {
    const { x, z } = closestPoint(point, rail)
    distance = Math.min(distance, Math.hypot(point.x - x, point.z - z))
  }

  return distance
}

// A shaft passing through a pocket mouth clears the far lip, not an
// imaginary continuation of the cushion across the opening.
function pocketBack(x: number, z: number, sin: number, cos: number, table: Table) {
  const { halfWidth, halfLength, pockets } = table
  const toX = (halfWidth + railBack + Math.sign(sin) * x) / Math.abs(sin)
  const toZ = (halfLength + railBack - Math.sign(cos) * z) / Math.abs(cos)
  const distance = Math.min(toX, toZ)

  for (const p of pockets) {
    const behind = (p.z - z) * cos - (p.x - x) * sin
    const lateral = (p.x - x) * cos + (p.z - z) * sin
    const span = p.lip ** 2 - lateral ** 2
    if ((distance - behind) ** 2 < span) return behind + Math.sqrt(span)
  }

  return distance
}

export function cueLine(ball: Point, angle: number, side: number, table = poolTable) {
  const { radius, rails } = table
  const sin = Math.sin(angle)
  const cos = Math.cos(angle)
  const x = ball.x + radius * side * cos
  const z = ball.z + radius * side * sin
  let distance = Infinity

  // The shaft runs backwards along (-sin, cos). Intersect its offset
  // centreline with each finite cushion face, including the pocket jaws.
  for (const { a, tx, tz, length } of rails) {
    const across = tx * cos + tz * sin
    if (Math.abs(across) < 1e-10) continue

    const dx = a.x - x
    const dz = a.z - z
    const along = -(dx * cos + dz * sin) / across
    if (along < -1e-9 || along > length + 1e-9) continue

    const behind = (dz + along * tz) * cos - (dx + along * tx) * sin
    if (behind > 0) distance = Math.min(distance, behind)
  }

  if (distance === Infinity) distance = pocketBack(x, z, sin, cos, table)
  return { x, z, sin, cos, distance: Math.max(radius, distance) }
}

export function onCloth(point: Point, table = poolTable) {
  const { halfWidth, halfLength, shelf, pockets, radius } = table
  const distance = (other: Point) => Math.hypot(point.x - other.x, point.z - other.z)

  // A ball may rest on a pocket shelf beyond the straight cushion noses.
  return Math.abs(point.x) <= halfWidth + shelf && Math.abs(point.z) <= halfLength + shelf &&
    pockets.every(p => distance(p) > p.drop) && railDistance(point, table) >= radius - 1e-9
}

export function clamp(value: number, limit: number) {
  return Math.max(-limit, Math.min(limit, value))
}
