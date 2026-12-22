import { aimedContact, ball, type Ball, type Direction } from '../simulation/physics.ts'
import { opponent, type Player, type ShotLog } from './shared.ts'
import { colours, cueInD, dPositions, isColour, redsLeft, spotColours, spots, valueOf, type Colour } from './snooker-table.ts'
import { snookerTable, type Point } from '../simulation/table.ts'

export type BallOn = 'red' | 'colour' | Colour
export type SnookerResult = 'pot' | 'noPot' | 'noContact' | 'wrongFirst' | 'wrongPot' | 'cueScratch' |
  'timeout' | 'freeSnooker' | 'pushFoul' | 'blackTie' | 'lastBlack' | 'lastFoul' | 'missLoss'

const diameter = 2 * snookerTable.radius

export function onBall(id: number, on: BallOn) {
  if (on === 'red') return id > 0 && id <= 15
  if (on === 'colour') return isColour(id)
  return id === on
}

// The cue centre travels on a tangent to a circle of twice the ball radius.
// Only balls not on can obstruct the two extreme edges of a legal target.
function visibleFrom(cue: Point, target: Ball, obstacles: Ball[], edge: number) {
  const x = target.x - cue.x
  const z = target.z - cue.z
  const distance = Math.hypot(x, z)
  if (distance <= diameter + 1e-9) return true

  const sin = edge * diameter / distance
  const cos = Math.sqrt(1 - sin * sin)
  const dx = (x * cos - z * sin) / distance
  const dz = (x * sin + z * cos) / distance
  const travel = distance * cos - (edge ? 0 : diameter)

  return obstacles.every(b => {
    const bx = b.x - cue.x
    const bz = b.z - cue.z
    const closest = Math.min(travel, Math.max(0, bx * dx + bz * dz))
    return Math.hypot(bx - dx * closest, bz - dz * closest) >= diameter - 1e-9
  })
}

function hasLine(balls: Ball[], on: BallOn, hand: boolean, fullHit: boolean, blocker?: number) {
  const live = balls.filter(b => b.id && b.pocket === null)
  const targets = live.filter(b => onBall(b.id, on))
  const obstacles = live.filter(b => !onBall(b.id, on) && (blocker === undefined || b.id === blocker))

  for (const cue of hand ? dPositions(balls) : [balls[0]!]) {
    if (targets.some(b => fullHit ? visibleFrom(cue, b, obstacles, 0) :
      visibleFrom(cue, b, obstacles, -1) && visibleFrom(cue, b, obstacles, 1))) return true
  }
  return false
}

export function snookered(balls: Ball[], on: BallOn, hand = false) {
  return !hasLine(balls, on, hand, false)
}

function nextOn(balls: Ball[]): BallOn {
  if (redsLeft(balls)) return 'red'
  return colours.find(id => balls[id]!.pocket === null) ?? 21
}

interface Replay {
  on: BallOn
  inHand: boolean
  fullHit: boolean
}

interface Outcome {
  result: SnookerResult
  next: Player
  inHand: boolean
  winner?: Player
}

export class SnookerFrame {
  points: [number, number] = [0, 0]
  best: [number, number] = [0, 0]
  run = 0
  on: BallOn = 'red'
  nomination: Colour | null = null
  freeBall = false
  penalty = 0
  made = 0
  decision: 'foul' | 'black' | null = null
  replay: Replay | null = null
  misses = 0
  decider = false

  get canNominate() {
    return this.on === 'colour' || this.freeBall
  }

  target(balls: Ball[], aim: Direction): Colour | null {
    if (this.nomination !== null) return this.nomination
    if (this.on !== 'colour') return this.on === 'red' ? null : this.on
    const id = aimedContact(balls, aim, snookerTable)?.target.id
    return id && isColour(id) ? id : null
  }

  remaining(balls: Ball[]) {
    const reds = redsLeft(balls)
    const available = colours.reduce((sum, id) => sum + (balls[id]!.pocket === null ? valueOf(id) : 0), 0)
    const extra = this.on === 'colour' ? 7 : !this.freeBall ? 0 : this.on === 'red' ? 8 : valueOf(this.on)
    return 8 * reds + available + extra
  }

  // A replacement restores the ball on and any in-hand right, never the
  // break or the penalty points already awarded to the other player.
  choose(choice: 'accept' | 'passBack' | 'replace') {
    if (!this.decision) throw new Error('No snooker decision pending')
    if (choice === 'replace') {
      if (!this.replay) throw new Error('No position to replace')
      this.on = this.replay.on
      this.misses = this.replay.fullHit ? this.misses + 1 : 0
    } else this.misses = 0

    if (choice !== 'accept') this.freeBall = false
    this.decision = this.replay = null
  }

  settle(player: Player, before: Ball[], balls: Ball[], log: ShotLog | null, inHand: boolean): Outcome {
    const other = opponent(player)
    const target = this.nomination
    const free = this.freeBall && target !== null
    const on = this.on
    const required = on === 'red' ? 1 : on === 'colour' ? (target ? valueOf(target) : 7) : valueOf(on)
    const legal = (id: number) => on === 'colour' ? id === target : onBall(id, on)
    const first = log?.first ?? null
    const pots = log ? [...log.pockets.keys()].filter(id => id !== 0) : []
    const scratch = !!log?.pockets.has(0)
    const lastBlack = on === 21
    const wrong = pots.filter(id => !legal(id) && !(free && id === target))
    const touching = (id: number) => Math.hypot(before[id]!.x - before[0]!.x, before[id]!.z - before[0]!.z) <= diameter + 1e-9
    const firstOn = (id: number) => free ? id === target : legal(id)
    const touchingOn = !inHand && before.some(b => b.id && b.pocket === null && firstOn(b.id) && touching(b.id))
    const missed = !touchingOn && (first === null || !firstOn(first))
    const pushed = !inHand && first !== null && touching(first)
    const priorRemaining = this.remaining(before)
    const priorGap = Math.abs(this.points[0] - this.points[1])

    let foul: SnookerResult | null = null
    if (!log) foul = 'timeout'
    else if (scratch) foul = 'cueScratch'
    else if (pushed) foul = 'pushFoul'
    else if (missed) foul = first === null ? 'noContact' : 'wrongFirst'
    else if (wrong.length) foul = 'wrongPot'
    else if (free && !pots.length && balls.filter(b => b.id && b.pocket === null).length > 2 &&
      !hasLine(balls, on, false, false, target)) foul = 'freeSnooker'

    // During clearance only the actual colour on stays down. A nominated
    // free ball returns to its spot even if it was potted with the ball on.
    const toSpot = pots.filter(isColour).filter(id => foul || id !== on)
    if (toSpot.length) spotColours(balls, toSpot)
    if (scratch) balls[0] = cueInD(balls)
    this.nomination = null
    this.freeBall = false
    this.made = this.penalty = 0
    this.replay = null

    if (foul) {
      const contacted = first !== null && (missed || pushed) && !(free && first === target) ? valueOf(first) : 0
      this.penalty = Math.max(4, required, contacted, ...wrong.map(valueOf))
      this.points[other] += this.penalty
      this.run = 0
      this.on = nextOn(balls)
    } else if (pots.length) {
      this.made = pots.length
      const earned = on === 'red' ? pots.length : required
      this.run += earned
      this.best[player] = Math.max(this.best[player], this.run)
      this.points[player] += earned
      this.on = on === 'red' ? 'colour' : nextOn(balls)
    } else {
      this.run = 0
      this.on = nextOn(balls)
    }

    if (lastBlack && (foul || pots.length)) {
      if (this.points[0] !== this.points[1]) {
        const winner = this.points[0] > this.points[1] ? 0 : 1
        return { result: foul ? 'lastFoul' : 'lastBlack', next: player, winner, inHand: false }
      }

      this.decider = true
      this.decision = 'black'
      this.run = 0
      this.misses = 0
      balls[21] = ball(21, spots[21].x, spots[21].z)
      balls[0] = cueInD(balls)
      return { result: 'blackTie', next: Math.random() < 0.5 ? 0 : 1, inHand: true }
    }

    if (foul) {
      const hand = scratch || (!log && inHand)
      if (log && missed && this.misses >= 2) return { result: 'missLoss', next: player, winner: other, inHand: false }

      this.decision = 'foul'
      this.freeBall = snookered(balls, this.on, hand)

      // Local players judge the effort, not the physics. Only repeated
      // failures from a restored, unobstructed position trigger a warning.
      if (log && missed && (this.misses > 0 || (priorGap <= priorRemaining &&
        Math.abs(this.points[0] - this.points[1]) <= this.remaining(balls)))) {
        this.replay = { on, inHand, fullHit: hasLine(before, on, inHand, true) }
      }
      return { result: foul, next: other, inHand: hand }
    }

    this.misses = 0
    if (pots.length) return { result: 'pot', next: player, inHand: false }
    return { result: 'noPot', next: other, inHand: false }
  }
}
