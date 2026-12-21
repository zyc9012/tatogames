import { ball, canPlace, type Ball, type Hit } from './physics.ts'
import { headSpot, radius } from './table.ts'

export type Hand = 'head' | 'any' | 'd' | null
export type Player = 0 | 1

export function opponent(player: Player): Player {
  return player === 0 ? 1 : 0
}

export function shuffle(ids: number[]) {
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const temp = ids[i]!
    ids[i] = ids[j]!
    ids[j] = temp
  }

  return ids
}

export function spotBall(balls: Ball[], id: 8 | 9) {
  // Every obstacle excludes an interval on the long string. Try the foot
  // spot, then the nearest free interval towards the foot rail, then up-table.
  const foot = -headSpot
  const cue = balls[0]!
  const cueClearance = 2 * radius + 0.001
  const candidates = [foot]
  for (const b of balls) {
    if (b.id === id || b.pocket !== null) continue
    const clearance = b.id === 0 ? cueClearance : 2 * radius + 1e-8
    if (Math.abs(b.x) >= clearance) continue
    const dz = Math.sqrt(clearance ** 2 - b.x ** 2)
    candidates.push(b.z - dz, b.z + dz)
  }

  const order = candidates.filter(z => z <= foot).sort((a, b) => b - a)
    .concat(candidates.filter(z => z > foot).sort((a, b) => a - b))
  // Unlike other object balls, the cue ball must not touch the spotted ball.
  const z = order.find(z => (cue.pocket !== null || Math.hypot(cue.x, cue.z - z) >= cueClearance - 1e-9) &&
    canPlace(balls, id, { x: 0, z }))
  if (z === undefined) throw new Error(`No legal spot for ball ${id}`)
  balls[id] = ball(id, 0, z)
}

export class ShotLog {
  first: number | null = null
  crossedHead = false
  rails = new Set<number>()
  pockets = new Map<number, number>()

  get objectRails() {
    return this.rails.size - Number(this.rails.has(0))
  }

  record(hit: Hit, cueZ: number) {
    if (this.first === null) {
      // Before first contact, the cue ball can reverse direction only at a rail.
      if (cueZ <= headSpot) this.crossedHead = true
      if (hit.type === 'ball' && (!hit.ball || !hit.target)) this.first = hit.ball || hit.target
    }

    if (hit.type === 'rail' && this.first !== null) this.rails.add(hit.ball)
    if (hit.type === 'pocket') this.pockets.set(hit.ball, hit.target)
  }
}
