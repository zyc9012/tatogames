import type { Setup } from './game.ts'
import { ball, canPlace, type Ball, type Hit } from './physics.ts'
import { headSpot, radius } from './table.ts'

export type Group = 'solids' | 'stripes'
export type Hand = 'head' | 'any' | null

export function groupOf(id: number): Group | null {
  if (id >= 1 && id <= 7) return 'solids'
  if (id >= 9 && id <= 15) return 'stripes'
  return null
}

export function remaining(balls: Ball[], group: Group) {
  return balls.filter(b => b.pocket === null && groupOf(b.id) === group).length
}

export function legalTarget(balls: Ball[], group: Group | null, id: number) {
  if (!id || balls[id]?.pocket !== null) return false
  if (id !== 8) return !group || groupOf(id) === group

  // On an open table a player can claim a group already cleared on the break.
  if (!group) return !remaining(balls, 'solids') || !remaining(balls, 'stripes')
  return !remaining(balls, group)
}

export function matchOrder() {
  const ids = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15]
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const temp = ids[i]!
    ids[i] = ids[j]!
    ids[j] = temp
  }

  ids.splice(4, 0, 8)
  const corner = groupOf(ids[10]!)
  if (groupOf(ids[14]!) === corner) {
    const other = ids.findIndex(id => id !== 8 && groupOf(id) !== corner)
    const temp = ids[14]!
    ids[14] = ids[other]!
    ids[other] = temp
  }

  return ids
}

export function spotEight(balls: Ball[]) {
  // Every obstacle excludes an interval on the long string. Try the foot
  // spot, then the nearest free interval towards the foot rail, then up-table.
  const foot = -headSpot
  const candidates = [foot]
  for (const b of balls) {
    if (b.id === 8 || b.pocket !== null) continue
    const clearance = 2 * radius + (b.id === 0 ? 0.001 : 1e-8)
    if (Math.abs(b.x) >= clearance) continue
    const dz = Math.sqrt(clearance ** 2 - b.x ** 2)
    candidates.push(b.z - dz, b.z + dz)
  }

  const order = candidates.filter(z => z <= foot).sort((a, b) => b - a)
    .concat(candidates.filter(z => z > foot).sort((a, b) => a - b))
  const z = order.find(z => canPlace(balls, 8, { x: 0, z }))
  if (z === undefined) throw new Error('No legal spot for the eight')
  balls[8] = ball(8, 0, z)
}

export class ShotLog {
  first: number | null = null
  crossedHead = false
  rails = new Set<number>()
  pockets = new Map<number, number>()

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

interface Turn {
  breaking: boolean
  group: Group | null
  safety: boolean
  hand: Hand
}

export function judge(turn: Turn, { balls, call }: Pick<Setup, 'balls' | 'call'>, log: ShotLog) {
  const { first, pockets, rails } = log
  const scratch = pockets.has(0)
  if (turn.breaking) {
    if (pockets.has(8)) return scratch ? 'breakEightScratch' : 'breakEight'
    if (scratch) return 'breakScratch'
    if (pockets.size) return 'breakPot'
    const objectRails = rails.size - Number(rails.has(0))
    return objectRails < 4 ? 'shortBreak' : 'dryBreak'
  }

  // Eligibility is determined before the stroke. The last group ball and
  // the eight cannot win the rack if pocketed on the same shot.
  const eight = pockets.has(8)
  if (eight && !legalTarget(balls, turn.group, 8)) return 'earlyEight'
  if (scratch) return eight ? 'scratchEight' : 'cueScratch'
  if (first === null) return 'noContact'
  if (!legalTarget(balls, turn.group, first) || (call.ball === 8 && first !== 8)) {
    return eight ? 'foulEight' : 'wrongFirst'
  }
  if (turn.hand === 'head' && balls[first]!.z > headSpot && !log.crossedHead) {
    return eight ? 'foulEight' : 'headFoul'
  }
  if (!pockets.size && !rails.size) return 'noRail'

  if (eight) {
    return !turn.safety && call.ball === 8 && pockets.get(8) === call.pocket ? 'wonEight' : 'wrongEight'
  }
  if (turn.safety) return 'safeTurn'
  return call.ball !== null && pockets.get(call.ball) === call.pocket ? 'calledPot' : 'missedCall'
}
