import type { Ball } from '../simulation/physics.ts'
import { shuffle, type ShotLog } from './shared.ts'

export type PushOut = 'available' | 'declared' | null

export function nineOrder() {
  const order = shuffle([2, 3, 4, 5, 6, 7, 8])
  order.unshift(1)
  order.splice(4, 0, 9)
  return order
}

export function lowestBall(balls: Ball[]) {
  // The simulation keeps balls indexed by number, including pocketed ones.
  return balls.find(b => b.id !== 0 && b.pocket === null)?.id ?? null
}

export function judgeNine(turn: { breaking: boolean; pushOut: PushOut }, before: Ball[], log: ShotLog,
  crossings: ReadonlySet<number>) {
  const { first, pockets, rails } = log
  if (pockets.has(0)) return 'cueScratch'
  if (turn.pushOut === 'declared') return 'pushPlayed'
  if (first === null) return 'noContact'
  if (first !== lowestBall(before)) return 'wrongFirst'

  if (turn.breaking) {
    if (!pockets.size && log.objectRails < 4) return 'weakBreak'

    // WPA regulation 16: a soft break offers the table, not ball in hand.
    // A ball that crosses the head string and then drops counts only once.
    const qualifying = new Set([...crossings, ...pockets.keys()])
    if (qualifying.size < 3) return 'softBreak'
  } else if (!pockets.size && !rails.size) return 'noRail'

  if (pockets.has(9)) {
    if (turn.breaking) return 'goldenBreak'
    return first === 9 ? 'wonNine' : 'comboNine'
  }
  return pockets.size ? 'ninePot' : 'nineMiss'
}
