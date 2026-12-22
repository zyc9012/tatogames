import type { Setup } from '../gameplay/game.ts'
import type { Ball } from '../simulation/physics.ts'
import { shuffle, type Hand, type ShotLog } from './shared.ts'
import { headSpot } from '../simulation/table.ts'

export type Group = 'solids' | 'stripes'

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
  const ids = shuffle([1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15])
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
    return log.objectRails < 4 ? 'shortBreak' : 'dryBreak'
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
