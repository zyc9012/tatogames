import type { Difficulty, Match } from '../gameplay/match.ts'
import { judgeNine, lowestBall } from '../rules/nine-ball.ts'
import type { Ball } from '../simulation/physics.ts'
import { spotBall } from '../rules/shared.ts'
import {
  angleTo, breaks, escapes, opportunity, potLines, selectShot, shot, simulate, skills, variations,
  type ComputerAction, type ComputerShot, type Position,
} from './shot-planner.ts'
import { poolTable } from '../simulation/table.ts'

export type NinePosition = Position & Pick<Match, 'pushOut' | 'tableOffered'>

function target(balls: Ball[]) {
  const id = lowestBall(balls)
  if (!id || balls[0]?.pocket !== null || balls[9]?.pocket !== null) throw new Error('Invalid 9-ball position')
  return balls[id]!
}

function leave(balls: Ball[]) {
  return opportunity(balls, [target(balls)], poolTable)
}

function attacks(position: NinePosition, level: Difficulty) {
  const { balls, spinStrength } = position
  const lines = potLines(position, [target(balls)], poolTable, level === 'beginner' ? undefined : balls[9])
  return lines.slice(0, skills[level].routes).flatMap(line => variations(line, level, spinStrength))
}

function alternatives(position: NinePosition, level: Difficulty) {
  const first = target(position.balls)
  const candidates = escapes(position, first, level)
  if (position.pushOut === 'available') {
    const angle = angleTo(position.balls[0]!, first)
    for (let i = 0; i < 8; i++) {
      const push = shot(angle + i * Math.PI / 4, 0.42)
      push.push = true
      candidates.push(push)
    }
  }
  return candidates
}

function trial(position: NinePosition, plan: ComputerShot) {
  const { before, balls, log, crossings } = simulate(position, plan, poolTable)
  const turn = plan.push ? { breaking: false, pushOut: 'declared' as const } : position
  const result = judgeNine(turn, before, log, crossings)
  if (result === 'pushPlayed' && log.pockets.has(9)) spotBall(balls, 9)
  return { result, balls } as const
}

// Follow the first viable natural pot at each depth. Limiting each extra
// stroke to two direct lines keeps the search bounded even with ball in hand.
function continuation(balls: Ball[], spinStrength: number, depth: number): number {
  const ease = leave(balls)
  if (!depth || !ease) return ease

  const next: NinePosition = { balls, spinStrength, hand: null, pushOut: null, breaking: false, tableOffered: false }
  for (const option of attacks(next, 'beginner')) {
    const follow = trial(next, option)
    if (follow.result === 'wonNine' || follow.result === 'comboNine') return 1
    if (follow.result === 'ninePot') {
      return 0.4 * ease + 0.35 + 0.25 * continuation(follow.balls, spinStrength, depth - 1)
    }
  }
  return 0.4 * ease
}

function score(position: NinePosition, plan: ComputerShot, level: Difficulty) {
  const { result, balls } = trial(position, plan)
  const { position: weight, lookahead } = skills[level]
  switch (result) {
    case 'wonNine':
    case 'comboNine':
    case 'goldenBreak':
      return 150
    case 'ninePot':
      return 80 + weight * continuation(balls, position.spinStrength, lookahead) - plan.speed
    case 'nineMiss':
      return 35 - weight * leave(balls) - plan.speed
    case 'pushPlayed':
      return 24 - 15 * Math.abs(leave(balls) - 0.12)
    case 'softBreak':
      return 5
    case 'cueScratch':
      return -30
    case 'noRail':
      return -5
    case 'noContact':
    case 'wrongFirst':
    case 'weakBreak':
      return -15
  }
}

export function planNine(position: NinePosition, level: Difficulty, random = Math.random): ComputerAction {
  if (position.tableOffered) return { type: leave(position.balls) >= 0.12 ? 'accept' : 'passBack' }

  const candidates = position.breaking ? breaks(target(position.balls), level, random) : attacks(position, level)
  return selectShot(level, random, candidates, plan => score(position, plan, level),
    position.breaking ? undefined : () => alternatives(position, level))
}
