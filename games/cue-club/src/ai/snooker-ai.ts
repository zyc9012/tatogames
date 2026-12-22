import type { Difficulty } from '../gameplay/match.ts'
import { canPlace, type Ball } from '../simulation/physics.ts'
import { opponent, type Player } from '../rules/shared.ts'
import {
  angleTo, distance, escapes, longKicks, opportunity, potLines, selectShot, shot, simulate, skills, variations,
  type ComputerAction, type ComputerShot, type Position,
} from './shot-planner.ts'
import { onBall, snookered, SnookerFrame } from '../rules/snooker.ts'
import { dPositions, isColour, valueOf } from '../rules/snooker-table.ts'
import { baulk, snookerTable as table } from '../simulation/table.ts'

export interface SnookerPosition extends Position {
  turn: Player
  frame: Pick<SnookerFrame, 'points' | 'on' | 'freeBall' | 'decision' | 'replay' | 'misses'>
}

function targets({ balls, frame }: SnookerPosition) {
  return balls.filter(b => b.id && b.pocket === null && (onBall(b.id, frame.on) || (frame.freeBall && isColour(b.id))))
}

function nominate(plan: ComputerShot, target: Ball, frame: SnookerPosition['frame']) {
  if (isColour(target.id) && target.id !== frame.on) plan.colour = target.id
  return plan
}

function decision(position: SnookerPosition): ComputerAction {
  const { balls, frame, hand } = position
  const legal = targets(position)
  if (frame.decision === 'black') {
    const best = potLines(position, legal, table)[0]
    return { type: best && best.alignment > 0.4 ? 'accept' : 'passBack' }
  }

  if (hand === 'd' || frame.freeBall || opportunity(balls, legal, table) > 0.12) return { type: 'accept' }
  // Do not judge a difficult escape as lack of effort. Only request
  // restoration when the referee found an unobstructed full-ball path.
  return { type: frame.replay?.fullHit ? 'replace' : 'passBack' }
}

function opening(position: SnookerPosition) {
  const options: ComputerShot[] = []
  const reds = targets(position)
  for (const sign of [-1, 1]) {
    const place = { x: sign * 0.15, z: baulk + 0.1 }
    if (!canPlace(position.balls, 0, place, table)) continue
    const edge = reds.reduce((a, b) => sign * a.x > sign * b.x ? a : b)
    const fraction = 2 * table.radius / distance(place, edge)
    for (const cut of [0.36, 0.8, 0.86]) {
      const angle = angleTo(place, edge) + sign * Math.asin(cut * fraction)
      for (const speed of [3.6, 3.9]) options.push(shot(angle, speed, place))
    }
  }
  return options
}

function attacks(position: SnookerPosition, level: Difficulty) {
  const lines = potLines(position, targets(position), table)
  // A nominated free colour scores the value on, not its face value.
  if (position.frame.on === 'colour') {
    lines.sort((a, b) => b.ease * (7 + valueOf(b.target.id)) - a.ease * (7 + valueOf(a.target.id)))
  }
  return lines.slice(0, skills[level].routes).flatMap(line =>
    variations(line, level, position.spinStrength).map(plan => nominate(plan, line.target, position.frame)))
}

function defences(position: SnookerPosition, level: Difficulty) {
  const { balls, frame, hand } = position
  const cue = balls[0]!
  const legal = targets(position)
  legal.sort((a, b) => distance(cue, a) - distance(cue, b))
  const options: ComputerShot[] = []
  for (const target of legal) {
    const angle = angleTo(cue, target)
    const touching = !hand && distance(cue, target) <= 2 * table.radius + 1e-9
    if (touching) options.push(nominate(shot(angle + Math.PI, 0.55), target, frame))
    options.push(nominate(shot(angle, 1.65), target, frame))
  }

  for (const target of legal.slice(0, 2)) {
    for (const plan of escapes(position, target, level, table)) options.push(nominate(plan, target, frame))
    if (hand === 'd') {
      for (const place of dPositions(balls, 2)) {
        options.push(nominate(shot(angleTo(place, target), 2, place), target, frame))
      }
    }
  }
  if (level !== 'beginner' && !opportunity(balls, legal, table)) {
    const target = legal[0]!
    for (const plan of longKicks(cue, target, table)) options.push(nominate(plan, target, frame))
  }
  return options
}

// Worker messages carry plain data. Each trial needs a fresh referee:
// settling a shot updates both point totals and the positions of colours.
function referee(state: SnookerPosition['frame']) {
  const frame = new SnookerFrame()
  frame.on = state.on
  frame.freeBall = state.freeBall
  frame.misses = state.misses
  frame.points = [...state.points]
  return frame
}

function trial(position: SnookerPosition, plan: ComputerShot) {
  const { before, balls, log } = simulate(position, plan, table)
  const frame = referee(position.frame)
  frame.nomination = plan.colour ?? null
  const { result } = frame.settle(position.turn, before, balls, log, position.hand === 'd')
  const next: SnookerPosition = { ...position, balls, frame, breaking: false, hand: null }
  return { result, next, frame }
}

function continuation(position: SnookerPosition, depth: number): number {
  const ease = opportunity(position.balls, targets(position), table)
  if (!depth || !ease) return ease

  for (const option of attacks(position, 'beginner')) {
    const { result, next, frame } = trial(position, option)
    if (result === 'lastBlack') return 1
    if (result === 'pot') {
      const points = frame.points[position.turn] - position.frame.points[position.turn]
      return 0.35 * ease + 0.25 + 0.03 * points + 0.25 * continuation(next, depth - 1)
    }
  }
  return 0.4 * ease
}

export function planSnooker(position: SnookerPosition, level: Difficulty, random = Math.random): ComputerAction {
  const { balls, frame, turn, breaking } = position
  if (!targets(position).length || balls[0]?.pocket !== null) throw new Error('Invalid snooker position')
  if (frame.decision) return decision(position)

  const { position: weight, lookahead } = skills[level]
  const deficit = frame.points[opponent(turn)] - frame.points[turn]
  const needsFoul = frame.on !== 21 && deficit > referee(frame).remaining(balls)

  function score(plan: ComputerShot) {
    const { result, next, frame: after } = trial(position, plan)
    if (after.penalty) return result === 'missLoss' ? -150 : -10 * after.penalty
    if (result === 'lastBlack' || result === 'blackTie') return 150
    if (result === 'pot') {
      const points = after.points[turn] - frame.points[turn]
      const value = 80 + 4 * points + weight * continuation(next, lookahead) - plan.speed
      return needsFoul ? value * 0.45 : value
    }

    // When behind by more than the table value, forcing a foul can
    // matter more than taking the next colour off the table.
    const hidden = snookered(next.balls, after.on)
    const leave = opportunity(next.balls, targets(next), table)
    const baulkReturn = breaking ? 50 + 5 * next.balls[0]!.z : 0
    return 33 + (hidden ? (needsFoul ? 60 : 9) : 0) + baulkReturn - weight * leave - plan.speed
  }

  const candidates = breaking ? opening(position) : attacks(position, level)
  return selectShot(level, random, candidates, score, () => defences(position, level))
}
