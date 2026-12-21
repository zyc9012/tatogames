import type { Difficulty, Match } from './match.ts'
import { judgeNine, lowestBall } from './nine-ball.ts'
import { aimedContact, ball, canPlace, maxSpeed, objectPath, Simulation, type Ball } from './physics.ts'
import { ShotLog, spotBall } from './rules.ts'
import { aim, resolveAim, type Aim } from './stroke.ts'
import { halfLength, halfWidth, headSpot, pockets, poolTable, radius, type Point } from './table.ts'

export type NinePosition = Pick<Match, 'balls' | 'breaking' | 'hand' | 'pushOut' | 'tableOffered' | 'spinStrength'>

export interface NineRequest {
  position: NinePosition
  difficulty: Difficulty
}

export interface ComputerShot {
  type: 'shot'
  place: Point | null
  aim: Aim
  speed: number
  push: boolean
}

export type ComputerAction = ComputerShot | { type: 'accept' | 'passBack' }

const diameter = 2 * radius
const skills = {
  beginner: { routes: 2, position: 0, lookahead: 0, angle: 0.016, power: 0.16 },
  amateur: { routes: 4, position: 12, lookahead: 0, angle: 0.006, power: 0.09 },
  pro: { routes: 6, position: 24, lookahead: 1, angle: 0.0028, power: 0.05 },
  master: { routes: 8, position: 32, lookahead: 2, angle: 0.0012, power: 0.025 },
}

const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z)
const angleTo = (a: Point, b: Point) => Math.atan2(b.x - a.x, a.z - b.z)
const behind = (p: Point, angle: number, gap: number) => ({
  x: p.x - gap * Math.sin(angle), z: p.z + gap * Math.cos(angle),
})

// The object needs a full diameter of clearance past every intervening ball.
function clear(balls: Ball[], start: Ball, end: Point, ignore?: number) {
  const dx = end.x - start.x
  const dz = end.z - start.z
  const span = dx * dx + dz * dz
  if (!span) return false
  return balls.every(b => {
    if (!b.id || b === start || b.id === ignore || b.pocket !== null) return true
    const x = b.x - start.x
    const z = b.z - start.z
    const t = Math.min(1, Math.max(0, (x * dx + z * dz) / span))
    return (x - t * dx) ** 2 + (z - t * dz) ** 2 >= diameter ** 2
  })
}

function destinations(balls: Ball[], target: Ball, combinations: boolean) {
  const goals: Point[] = pockets.filter(p => clear(balls, target, p))
  if (combinations && target.id !== 9) {
    const nine = balls[9]!
    for (const pocket of pockets) {
      const angle = angleTo(nine, pocket)
      const ghost = behind(nine, angle, diameter)
      if (Math.cos(angleTo(target, ghost) - angle) > 0.4 && clear(balls, nine, pocket, target.id) &&
        clear(balls, target, ghost, nine.id)) goals.push(ghost)
    }
  }
  return goals
}

function cut(cue: Point, target: Ball, goal: Point) {
  const direction = angleTo(target, goal)
  const ghost = behind(target, direction, diameter)
  const angle = angleTo(cue, ghost)
  const alignment = Math.cos(angle - direction)
  const range = distance(cue, ghost) + distance(target, goal)
  return { angle, direction, alignment, range, ease: alignment / (1 + range) }
}

// A blocked first contact is worse than a difficult cut, even if both
// leave no obvious pot. This is also how we value the opponent's leave.
function opportunity(balls: Ball[]) {
  const target = balls[lowestBall(balls)!]!
  const cue = balls[0]!
  const visible = (angle: number) => aimedContact(balls, { angle, top: 0, side: 0 })?.target === target
  let best = visible(angleTo(cue, target)) ? 0.12 : 0
  for (const goal of destinations(balls, target, false)) {
    const route = cut(cue, target, goal)
    if (route.ease > best && visible(route.angle)) best = route.ease
  }
  return best
}

function shot(angle: number, speed: number, place: Point | null = null): ComputerShot {
  return { type: 'shot', place, aim: { ...aim(), angle }, speed, push: false }
}

function startingBalls(balls: Ball[], place: Point | null) {
  return place ? [ball(0, place.x, place.z), ...balls.slice(1)] : balls
}

function attacks(position: NinePosition, target: Ball, level: Difficulty) {
  const { balls, hand, spinStrength } = position
  const routes = []
  for (const goal of destinations(balls, target, level !== 'beginner')) {
    const places: (Point | null)[] = [null]
    if (hand === 'any') {
      const direction = angleTo(target, goal)
      for (const offset of [0, -0.45, 0.45, -0.9, 0.9]) {
        const point = behind(target, direction + offset, 0.24)
        if (canPlace(balls, 0, point)) places.push(point)
      }
    }

    for (const place of places) {
      const start = startingBalls(balls, place)
      const cue = start[0]!
      const route = cut(cue, target, goal)
      if (route.alignment < 0.12) continue
      const path = objectPath(start, { angle: route.angle, side: 0, top: 0 }, poolTable)
      if (path?.target !== target) continue

      // Correct the ghost-ball centre for throw measured by the actual solver.
      const error = Math.sin(route.direction - angleTo(target, path))
      const corrected = angleTo(cue, behind(target, route.direction + error, diameter))
      routes.push({ ...route, corrected, place })
    }
  }

  const candidates: ComputerShot[] = []
  routes.sort((a, b) => b.ease - a.ease)
  for (const route of routes.slice(0, skills[level].routes)) {
    const speed = Math.min(4.8, 1.05 + 0.58 * route.range / Math.max(0.35, route.alignment))
    candidates.push(shot(route.corrected, speed, route.place), shot(route.angle, speed * 1.15, route.place))
    if (level === 'beginner' || !spinStrength) continue
    for (const top of [-0.32, 0.29]) {
      const option = shot(route.corrected, speed * (top < 0 ? 1.35 : 0.92), route.place)
      option.aim.top = top
      candidates.push(option)
    }
    if (level === 'amateur') continue
    for (const side of [-0.2, 0.2]) {
      const option = shot(route.corrected, speed * 1.2, route.place)
      option.aim.side = side
      candidates.push(option)
    }
  }
  return candidates
}

function mirrors(point: Point) {
  return [-1, 1].flatMap(sign => [
    { x: sign * 2 * (halfWidth - radius) - point.x, z: point.z },
    { x: point.x, z: sign * 2 * (halfLength - radius) - point.z },
  ])
}

function escapes(position: NinePosition, target: Ball, level: Difficulty) {
  const { balls, hand, pushOut } = position
  const cue = balls[0]!
  const angle = angleTo(cue, target)
  const fraction = Math.min(1, diameter / distance(cue, target))
  const candidates: ComputerShot[] = []
  for (const offset of [0, -0.45, 0.45, -0.85, 0.85]) {
    const heading = angle + Math.asin(offset * fraction)
    candidates.push(shot(heading, 1.45), shot(heading, 2.6))
  }

  if (hand === 'any') {
    for (let i = 0; i < 12; i++) {
      const heading = i * Math.PI / 6
      const place = behind(target, heading, 0.16)
      if (canPlace(balls, 0, place)) candidates.push(shot(heading, 1.6, place))
    }
  }

  // Mirrors seed kicks and banks. Rubber losses and jaw contacts are
  // evaluated by simulation rather than assuming a perfect reflection.
  for (const mirror of mirrors(target)) {
    for (const delta of level === 'beginner' ? [0] : [0, -0.045, 0.045, -0.09, 0.09]) {
      candidates.push(shot(angleTo(cue, mirror) + delta, 2.75))
    }
  }
  if (level === 'pro' || level === 'master') {
    for (const pocket of pockets) {
      for (const mirror of mirrors(pocket)) {
        const route = cut(cue, target, mirror)
        if (route.alignment > 0.35) candidates.push(shot(route.angle, 2.65))
      }
    }
    for (const speed of [6.8, 7.7]) {
      const jump = shot(angle, speed)
      jump.aim.elevation = Math.PI / 4
      candidates.push(jump)
    }
  }
  if (pushOut === 'available') {
    for (let i = 0; i < 8; i++) {
      const push = shot(angle + i * Math.PI / 4, 0.42)
      push.push = true
      candidates.push(push)
    }
  }
  return candidates
}

function trial(position: NinePosition, plan: ComputerShot) {
  const before = startingBalls(position.balls, plan.place)
  const sim = new Simulation(structuredClone(before))
  const cue = sim.balls[0]!
  const log = new ShotLog()
  const tip = resolveAim(sim.balls, cue, plan.aim, sim.table)
  sim.strike({ ...tip, speed: plan.speed, spinStrength: position.spinStrength })
  sim.advance(30, hit => log.record(hit, cue.z, sim.cueCrossedHead))
  if (sim.moving) throw new Error('Computer trial did not settle')

  const turn = plan.push ? { breaking: false, pushOut: 'declared' as const } : position
  const result = judgeNine(turn, before, log, sim.headCrossings)
  if (result === 'pushPlayed' && log.pockets.has(9)) spotBall(sim.balls, 9)
  return { result, balls: sim.balls } as const
}

// Follow the first viable natural pot at each depth. Limiting each extra
// stroke to two direct lines keeps the search bounded even with ball in hand.
function continuation(balls: Ball[], spinStrength: number, depth: number): number {
  const ease = opportunity(balls)
  if (!depth || !ease) return ease

  const next: NinePosition = { balls, spinStrength, hand: null, pushOut: null, breaking: false, tableOffered: false }
  for (const option of attacks(next, balls[lowestBall(balls)!]!, 'beginner')) {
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
      return 35 - weight * opportunity(balls) - plan.speed
    case 'pushPlayed':
      return 24 - 15 * Math.abs(opportunity(balls) - 0.12)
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
  const { balls, breaking, tableOffered } = position
  const id = lowestBall(balls)
  if (!id || balls[0]?.pocket !== null || balls[9]?.pocket !== null) throw new Error('Invalid 9-ball position')
  if (tableOffered) return { type: opportunity(balls) >= 0.12 ? 'accept' : 'passBack' }

  const target = balls[id]!
  const skill = skills[level]
  let best: ComputerShot | undefined
  let value = -Infinity
  function consider(candidate: ComputerShot) {
    const rating = score(position, candidate, level)
    if (rating > value) {
      best = candidate
      value = rating
    }
  }

  if (breaking) {
    for (let i = 0; i < skill.routes; i++) {
      const place = { x: (random() - 0.5) * 0.84, z: headSpot + 0.08 }
      consider(shot(angleTo(place, target), 7.6 + 1.6 * random(), place))
    }
  } else {
    for (const option of attacks(position, target, level)) consider(option)
    if (value < 70) {
      for (const option of escapes(position, target, level)) consider(option)
    }
  }
  if (!best) throw new Error('No 9-ball shot candidates')

  // Execution error is sampled once, after selection. Never replay a miss.
  best.aim.angle += (random() + random() - 1) * skill.angle
  best.speed = Math.min(maxSpeed, best.speed * (1 + (random() + random() - 1) * skill.power))
  return best
}
