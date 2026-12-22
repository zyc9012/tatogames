import { groupOf, judge, legalTarget, type Group } from '../rules/eight-ball.ts'
import type { Difficulty, Match } from '../gameplay/match.ts'
import { canPlace, type Ball } from '../simulation/physics.ts'
import {
  angleTo, breaks, distance, escapes, longKicks, opportunity, potLines, selectShot, shot, simulate, skills, variations,
  type ComputerAction, type ComputerShot, type Position,
} from './shot-planner.ts'
import { headSpot, poolTable } from '../simulation/table.ts'

export type EightPosition = Position & Pick<Match, 'group' | 'result'>

function targets(balls: Ball[], group: Group | null) {
  return balls.filter(b => legalTarget(balls, group, b.id))
}

function attacks(position: EightPosition, level: Difficulty) {
  const lines = potLines(position, targets(position.balls, position.group), poolTable)
  return lines.slice(0, skills[level].routes).flatMap(line =>
    variations(line, level, position.spinStrength).map(plan => ({
      ...plan, call: { ball: line.target.id, pocket: line.pocket },
    })))
}

function alternatives(position: EightPosition, level: Difficulty) {
  const cue = position.balls[0]!
  const legal = targets(position.balls, position.group)
  legal.sort((a, b) => distance(cue, a) - distance(cue, b))

  const options = legal.map(target => shot(angleTo(cue, target), 1.8))
  for (const target of legal.slice(0, 2)) {
    options.push(...escapes(position, target, level))
    if (position.hand !== 'head' || target.z <= headSpot) continue

    // The cue must first cross the string. Aim at the target's reflection
    // behind the foot cushion from both sides of the kitchen.
    const mirror = { x: target.x, z: -2 * (poolTable.halfLength - poolTable.radius) - target.z }
    for (const x of [-0.45, -0.24, 0.24, 0.45]) {
      const place = { x, z: headSpot + 0.08 }
      if (!canPlace(position.balls, 0, place)) continue
      for (const delta of [0, -0.015, 0.015]) options.push(shot(angleTo(place, mirror) + delta, 3.6, place))
    }
  }
  if (level !== 'beginner' && (position.hand === 'head' || !opportunity(position.balls, legal, poolTable))) {
    options.push(...longKicks(cue, legal[0]!, poolTable))
  }
  return options
}

function trial(position: EightPosition, plan: ComputerShot) {
  const { before, balls, log } = simulate(position, plan, poolTable)
  // A rail-first escape can double as a bank or combination. Declare
  // the predicted pocket before execution error, never after the live shot.
  if (!position.breaking && !plan.call) {
    plan.call = 'safety'
    for (const [id, pocket] of log.pockets) {
      if (legalTarget(before, position.group, id)) {
        plan.call = { ball: id, pocket }
        break
      }
    }
  }

  const { call: declaration } = plan
  const safety = declaration === 'safety'
  const call = declaration && !safety ? declaration : { ball: null, pocket: null }
  const { breaking, group, hand } = position
  const result = judge({ breaking, group, hand, safety }, { balls: before, call }, log)
  const next = result === 'calledPot' && call.ball ? groupOf(call.ball) : group
  return { result, balls, group: next } as const
}

function continuation(balls: Ball[], group: Group | null, spinStrength: number, depth: number): number {
  const ease = opportunity(balls, targets(balls, group), poolTable)
  if (!depth || !ease) return ease

  const next: EightPosition = { balls, group, spinStrength, breaking: false, hand: null, result: null }
  for (const option of attacks(next, 'beginner')) {
    const follow = trial(next, option)
    if (follow.result === 'wonEight') return 1
    if (follow.result === 'calledPot') {
      return 0.4 * ease + 0.35 + 0.25 * continuation(follow.balls, follow.group, spinStrength, depth - 1)
    }
  }
  return 0.4 * ease
}

function score(position: EightPosition, plan: ComputerShot, level: Difficulty) {
  const { result, balls, group } = trial(position, plan)
  const { position: weight, lookahead } = skills[level]
  switch (result) {
    case 'wonEight':
      return 150
    case 'calledPot':
    case 'breakPot':
      return 80 + weight * continuation(balls, group, position.spinStrength, lookahead) - plan.speed
    case 'breakEight':
      return 70
    case 'dryBreak':
    case 'safeTurn':
    case 'missedCall': {
      const other = !group ? null : group === 'solids' ? 'stripes' : 'solids'
      const leave = opportunity(balls, targets(balls, other), poolTable)
      return 35 - weight * leave - plan.speed + (result === 'safeTurn' ? 1 : 0)
    }
    case 'wrongEight':
    case 'earlyEight':
    case 'foulEight':
    case 'scratchEight':
      return -150
    case 'breakScratch':
    case 'breakEightScratch':
    case 'cueScratch':
    case 'headFoul':
      return -30
    case 'shortBreak':
    case 'noContact':
    case 'wrongFirst':
    case 'noRail':
      return -15
  }
}

export function planEight(position: EightPosition, level: Difficulty, random = Math.random): ComputerAction {
  const { balls, breaking, result } = position
  if (result === 'breakEight' || result === 'breakEightScratch') return { type: 'spot' }
  if (result === 'shortBreak') {
    const playable = opportunity(balls, targets(balls, null), poolTable) > 0.12
    return { type: playable ? 'accept' : 'takeBreak' }
  }

  // The number at the apex is shuffled, but its centre is on the foot spot.
  const candidates = breaking
    ? breaks({ x: 0, z: -headSpot }, level, random)
    : attacks(position, level)
  return selectShot(level, random, candidates, plan => score(position, plan, level),
    breaking ? undefined : () => alternatives(position, level))
}
