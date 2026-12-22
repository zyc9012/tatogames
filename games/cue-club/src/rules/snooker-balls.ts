import { ball, canPlace, packedBalls, type Ball } from '../simulation/physics.ts'
import { baulk, dRadius, inD, snookerTable, type Point } from '../simulation/table.ts'

const { halfLength, radius } = snookerTable
const diameter = 2 * radius

// IDs 1–15 are interchangeable reds. Colours follow in clearance order.
export const colours = [16, 17, 18, 19, 20, 21] as const
export type Colour = typeof colours[number]
export const spots: Record<Colour, Point> = {
  16: { x: dRadius, z: baulk },
  17: { x: -dRadius, z: baulk },
  18: { x: 0, z: baulk },
  19: { x: 0, z: 0 },
  20: { x: 0, z: -halfLength / 2 },
  21: { x: 0, z: -halfLength + 0.324 },
}

export function isColour(id: number): id is Colour {
  return Number.isInteger(id) && id >= 16 && id <= 21
}

export function valueOf(id: number) {
  return isColour(id) ? id - 14 : 1
}

export function redsLeft(balls: Ball[]) {
  return balls.filter(b => b.id > 0 && b.id <= 15 && b.pocket === null).length
}

export function snookerRack() {
  const reds = Array.from({ length: 15 }, (_, i) => i + 1)
  const triangle = packedBalls(reds, spots[20].z - diameter - 0.001, radius)
  const placed = colours.map(id => ball(id, spots[id].x, spots[id].z))
  return [ball(0, -0.135, baulk + 0.11), ...triangle, ...placed]
}

export function* dPositions(balls: Ball[], rings = 32) {
  // Check the boundary as well as the interior when testing an in-hand snooker.
  const points = [{ x: -0.135, z: baulk + 0.11 }, { x: 0.135, z: baulk + 0.11 }]
  for (const p of points) if (canPlace(balls, 0, p, snookerTable)) yield p

  for (let ring = rings; ring >= 0; ring--) {
    const steps = Math.max(1, 4 * ring)
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI * i / steps
      const r = ring * dRadius / rings
      const p = { x: r * Math.cos(a), z: baulk + r * Math.sin(a) }
      if (inD(p) && canPlace(balls, 0, p, snookerTable)) yield p
    }
  }
}

export function cueInD(balls: Ball[]) {
  const p = dPositions(balls).next().value
  if (!p) throw new Error('No legal snooker cue position in the D')
  return ball(0, p.x, p.z)
}

export function spotColours(balls: Ball[], ids: Colour[]) {
  const descending = [...colours].reverse()
  for (const id of descending) {
    if (!ids.includes(id)) continue
    const own = spots[id]
    const clear = (p: Point) => canPlace(balls, id, p, snookerTable) &&
      balls.every(b => b.id === id || b.pocket !== null || Math.hypot(p.x - b.x, p.z - b.z) > diameter)
    const spot = [own, ...descending.map(other => spots[other])].find(clear)
    if (spot) {
      balls[id] = ball(id, spot.x, spot.z)
      continue
    }

    // With all six spots covered, search the edges of occupied intervals
    // towards the black end first. Leave a small gap to avoid touching balls.
    const candidates: Point[] = []
    for (const b of balls) {
      if (b.id === id || b.pocket !== null || Math.abs(b.x - own.x) > diameter) continue
      const dz = Math.sqrt(diameter ** 2 - (b.x - own.x) ** 2) + 0.0001
      candidates.push({ x: own.x, z: b.z - dz }, { x: own.x, z: b.z + dz })
    }

    const legal = candidates.filter(clear)
    const top = legal.filter(p => p.z < own.z).sort((a, b) => b.z - a.z)
    const nearest = top[0] ?? legal.sort((a, b) => a.z - b.z)[0]
    if (!nearest) throw new Error('No legal snooker colour spot')
    balls[id] = ball(id, nearest.x, nearest.z)
  }
}
