import type { Difficulty, Match, MatchChoice } from '../gameplay/match.ts'
import { aimedContact, ball, canPlace, maxSpeed, objectPath, Simulation, type Ball } from '../simulation/physics.ts'
import { ShotLog } from '../rules/shared.ts'
import { dPositions, type Colour } from '../rules/snooker-balls.ts'
import { aim, resolveAim, type Aim } from '../simulation/stroke.ts'
import { headSpot, poolTable, type Point, type Table } from '../simulation/table.ts'

export type Position = Pick<Match, 'balls' | 'breaking' | 'hand' | 'spinStrength'>

export interface ComputerShot {
  type: 'shot'
  place: Point | null
  aim: Aim
  speed: number
  push?: boolean
  call?: { ball: number; pocket: number } | 'safety'
  colour?: Colour
}

export type ComputerAction = ComputerShot | { type: MatchChoice }

export const skills = {
  beginner: { routes: 2, position: 0, lookahead: 0, angle: 0.016, power: 0.16 },
  amateur: { routes: 4, position: 12, lookahead: 0, angle: 0.006, power: 0.09 },
  pro: { routes: 6, position: 24, lookahead: 1, angle: 0.0028, power: 0.05 },
  master: { routes: 8, position: 32, lookahead: 2, angle: 0.0012, power: 0.025 },
}

export const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.z - a.z)
export const angleTo = (a: Point, b: Point) => Math.atan2(b.x - a.x, a.z - b.z)
const behind = (p: Point, angle: number, gap: number) => ({
  x: p.x - gap * Math.sin(angle), z: p.z + gap * Math.cos(angle),
})

// The object needs a full diameter of clearance past every intervening ball.
function clear(balls: Ball[], start: Ball, end: Point, diameter: number, ignore?: number) {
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

function cut(cue: Point, target: Ball, goal: Point, diameter: number) {
  const direction = angleTo(target, goal)
  const ghost = behind(target, direction, diameter)
  const angle = angleTo(cue, ghost)
  const alignment = Math.cos(angle - direction)
  const range = distance(cue, ghost) + distance(target, goal)
  return { angle, direction, alignment, range, ease: alignment / (1 + range) }
}

// A blocked first contact is worse than a difficult cut, even if both
// leave no obvious pot. This is also how we value the opponent's leave.
export function opportunity(balls: Ball[], targets: Ball[], table: Table) {
  const cue = balls[0]!
  const diameter = 2 * table.radius
  let best = 0
  for (const target of targets) {
    const visible = (angle: number) => aimedContact(balls, { angle, top: 0, side: 0 }, table)?.target === target
    if (!best && visible(angleTo(cue, target))) best = 0.12
    for (const goal of table.pockets) {
      const route = cut(cue, target, goal, diameter)
      if (route.ease > best && clear(balls, target, goal, diameter) && visible(route.angle)) best = route.ease
    }
  }
  return best
}

export function shot(angle: number, speed: number, place: Point | null = null): ComputerShot {
  return { type: 'shot', place, aim: { ...aim(), angle }, speed }
}

function startingBalls(balls: Ball[], place: Point | null) {
  return place ? [ball(0, place.x, place.z), ...balls.slice(1)] : balls
}

export function breaks(target: Point, level: Difficulty, random: () => number) {
  return Array.from({ length: skills[level].routes }, () => {
    const place = { x: (random() - 0.5) * 0.84, z: headSpot + 0.08 }
    return shot(angleTo(place, target), 7.6 + 1.6 * random(), place)
  })
}

function destinations(balls: Ball[], target: Ball, table: Table, combination?: Ball) {
  const diameter = 2 * table.radius
  const goals: { point: Point; pocket: number }[] = []
  for (const [pocket, point] of table.pockets.entries()) {
    if (clear(balls, target, point, diameter)) goals.push({ point, pocket })
  }
  if (combination && combination !== target) {
    for (const [pocket, point] of table.pockets.entries()) {
      const angle = angleTo(combination, point)
      const ghost = behind(combination, angle, diameter)
      if (Math.cos(angleTo(target, ghost) - angle) > 0.4 && clear(balls, combination, point, diameter, target.id) &&
        clear(balls, target, ghost, diameter, combination.id)) goals.push({ point: ghost, pocket })
    }
  }
  return goals
}

export function potLines(position: Position, targets: Ball[], table: Table, combination?: Ball) {
  const { balls, hand } = position
  const diameter = 2 * table.radius
  const lines = []
  const starts: (Point | null)[] = [null]
  if (hand === 'd') starts.push(...dPositions(balls, 2))
  if (hand === 'head') {
    for (const x of [0, -0.2, 0.2, -0.45, 0.45]) {
      const place = { x, z: headSpot + 0.08 }
      if (canPlace(balls, 0, place, table)) starts.push(place)
    }
  }

  for (const target of targets) {
    if (hand === 'head' && target.z > headSpot) continue
    for (const { point, pocket } of destinations(balls, target, table, combination)) {
      const places = starts.slice()
      if (hand === 'any') {
        const direction = angleTo(target, point)
        for (const offset of [0, -0.45, 0.45, -0.9, 0.9]) {
          const place = behind(target, direction + offset, 0.24)
          if (canPlace(balls, 0, place, table)) places.push(place)
        }
      }

      for (const place of places) {
        const start = startingBalls(balls, place)
        const cue = start[0]!
        const route = cut(cue, target, point, diameter)
        if (route.alignment < 0.12) continue
        const path = objectPath(start, { angle: route.angle, side: 0, top: 0 }, table)
        if (path?.target !== target) continue

        // Correct the ghost-ball centre for throw measured by the actual solver.
        const error = Math.sin(route.direction - angleTo(target, path))
        const corrected = angleTo(cue, behind(target, route.direction + error, diameter))
        lines.push({ ...route, corrected, place, target, pocket })
      }
    }
  }
  return lines.sort((a, b) => b.ease - a.ease)
}

export function variations(route: ReturnType<typeof potLines>[number], level: Difficulty, spinStrength: number) {
  const speed = Math.min(4.8, 1.05 + 0.58 * route.range / Math.max(0.35, route.alignment))
  const candidates = [shot(route.corrected, speed, route.place), shot(route.angle, speed * 1.15, route.place)]
  if (level === 'beginner' || !spinStrength) return candidates

  for (const top of [-0.32, 0.29]) {
    const option = shot(route.corrected, speed * (top < 0 ? 1.35 : 0.92), route.place)
    option.aim.top = top
    candidates.push(option)
  }
  if (level !== 'amateur') {
    for (const side of [-0.2, 0.2]) {
      const option = shot(route.corrected, speed * 1.2, route.place)
      option.aim.side = side
      candidates.push(option)
    }
  }
  return candidates
}

function mirrors(point: Point, { halfWidth, halfLength, radius }: Table) {
  return [-1, 1].flatMap(sign => [
    { x: sign * 2 * (halfWidth - radius) - point.x, z: point.z },
    { x: point.x, z: sign * 2 * (halfLength - radius) - point.z },
  ])
}

// Single-rail mirrors can land right in a side pocket. Try a second
// cushion and sample around the geometric line to allow for spin loss.
export function longKicks(cue: Point, target: Point, table: Table) {
  const options: ComputerShot[] = []
  for (const first of mirrors(target, table)) {
    for (const second of mirrors(first, table)) {
      if (distance(second, target) < 1e-6) continue
      const angle = angleTo(cue, second)
      for (const offset of [0, -0.04, 0.04, -0.08, 0.08]) options.push(shot(angle + offset, 3.2))
    }
  }
  return options
}

export function escapes(position: Position, target: Ball, level: Difficulty, table = poolTable) {
  const { balls, hand } = position
  const diameter = 2 * table.radius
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
      if (canPlace(balls, 0, place, table)) candidates.push(shot(heading, 1.6, place))
    }
  }

  // Mirrors seed kicks and banks. Rubber losses and jaw contacts are
  // evaluated by simulation rather than assuming a perfect reflection.
  for (const mirror of mirrors(target, table)) {
    for (const delta of level === 'beginner' ? [0] : [0, -0.045, 0.045, -0.09, 0.09]) {
      candidates.push(shot(angleTo(cue, mirror) + delta, 2.75))
    }
  }
  if (level === 'pro' || level === 'master') {
    for (const pocket of table.pockets) {
      for (const mirror of mirrors(pocket, table)) {
        const route = cut(cue, target, mirror, diameter)
        if (route.alignment > 0.35) candidates.push(shot(route.angle, 2.65))
      }
    }
    if (!table.snooker) for (const speed of [6.8, 7.7]) {
      const jump = shot(angle, speed)
      jump.aim.elevation = Math.PI / 4
      candidates.push(jump)
    }
  }
  return candidates
}

export function simulate(position: Position, plan: ComputerShot, table: Table) {
  const before = startingBalls(position.balls, plan.place)
  const sim = new Simulation(structuredClone(before), table)
  const cue = sim.balls[0]!
  const log = new ShotLog()
  const tip = resolveAim(sim.balls, cue, plan.aim, table)
  sim.strike({ ...tip, speed: plan.speed, spinStrength: position.spinStrength })
  sim.advance(30, hit => log.record(hit, cue.z, sim.cueCrossedHead))
  if (sim.moving) throw new Error('Computer trial did not settle')

  return { before, balls: sim.balls, log, crossings: sim.headCrossings }
}

export function selectShot(level: Difficulty, random: () => number, candidates: ComputerShot[],
  score: (plan: ComputerShot) => number, alternatives?: () => ComputerShot[]) {
  const skill = skills[level]
  let best: ComputerShot | undefined
  let value = -Infinity
  function consider(candidate: ComputerShot) {
    const rating = score(candidate)
    if (rating > value) {
      best = candidate
      value = rating
    }
  }

  for (const option of candidates) consider(option)
  if (value < 70 && alternatives) {
    for (const option of alternatives()) consider(option)
  }
  if (!best) throw new Error('No computer shot candidates')

  // Execution error is sampled once, after selection. Never replay a miss.
  best.aim.angle += (random() + random() - 1) * skill.angle
  best.speed = Math.min(maxSpeed, best.speed * (1 + (random() + random() - 1) * skill.power))
  return best
}
