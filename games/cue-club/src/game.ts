import { aimedContact, ball, canPlace, defaultSpinStrength, Simulation, type Ball, type Hit } from './physics.ts'
import { aim, cueElevation, limitSpin, type Aim } from './stroke.ts'
import { pockets, poolTable, snookerTable, type Point } from './table.ts'

export type Discipline = 'eight' | 'nine' | 'snooker'

export interface Call {
  ball: number | null
  pocket: number | null
}

export interface Setup {
  balls: Ball[]
  aim: Aim
  call: Call
  automatic: boolean
}

export abstract class Game {
  readonly discipline: Discipline
  simulation: Simulation
  aim = aim()
  call: Call = { ball: null, pocket: null }
  previous: Setup | null = null
  shots = 0
  speed = 0
  spinStrength = defaultSpinStrength

  constructor(discipline: Discipline, balls: Ball[]) {
    this.discipline = discipline
    this.simulation = new Simulation(balls, discipline === 'snooker' ? snookerTable : poolTable)
  }

  get table() {
    return this.simulation.table
  }

  get balls() {
    return this.simulation.balls
  }

  get cue() {
    return this.balls[0]!
  }

  get rolling() {
    return this.simulation.moving
  }

  get canStrike() {
    return !this.rolling
  }

  get automaticCall() {
    if (this.discipline !== 'eight' || this.rolling || this.call.ball !== null || this.call.pocket !== null) return null
    const contact = aimedContact(this.balls, this.shotAim())
    if (!contact) return null

    // For a cut, the object ball follows the line of centres at impact,
    // not the cue's travel direction. Compare angles, not pocket distances.
    const { target, cue } = contact
    const nx = target.x - cue.x
    const nz = target.z - cue.z
    let best = 0
    let pocket: number | null = null
    for (const [i, p] of pockets.entries()) {
      const dx = p.x - target.x
      const dz = p.z - target.z
      const alignment = (dx * nx + dz * nz) / Math.hypot(dx, dz)
      if (alignment > best + 1e-9) {
        best = alignment
        pocket = i
      } else if (Math.abs(alignment - best) < 1e-9) {
        // Do not choose arbitrarily between equally aligned pockets.
        pocket = null
      }
    }

    return pocket === null ? null : { ball: target.id, pocket }
  }

  // The eye, follow-through and tip indicator stay at the stroke origin during play.
  get shotOrigin() {
    return this.rolling ? this.previous!.balls[0]! : this.cue
  }

  // Turning or moving the ball can free the selected tip without another adjustment.
  shotAim(cue: Point = this.shotOrigin) {
    const { aim } = this
    const tip = { ...aim, ...limitSpin(cue, aim.angle, aim.side, aim.top, this.table) }
    const balls = this.rolling ? this.previous!.balls : this.balls
    const elevation = cueElevation(balls, cue, tip, this.table)
    return { ...tip, elevation, spinStrength: this.spinStrength }
  }

  strike(speed: number, spinStrength = this.spinStrength) {
    if (!this.canStrike) throw new Error('Shot is not ready')

    const { balls, aim, automaticCall } = this
    // The referee must use the call shown before impact, never the eventual pot.
    const setup = structuredClone({ balls, aim, call: automaticCall ?? this.call, automatic: !!automaticCall })
    this.simulation.strike({ ...this.shotAim(), speed, spinStrength })

    this.previous = setup
    this.speed = speed
    this.shots++
  }

  advance(seconds: number, onHit: (hit: Hit) => void) {
    if (!this.rolling) return
    this.simulation.advance(seconds, onHit)
    if (this.rolling) return

    // Rule decisions use the pre-shot table, even if several balls fell together.
    this.settle(this.previous!)
    this.resetStroke()
  }

  protected resetStroke() {
    this.aim.side = this.aim.top = this.aim.elevation = 0
    this.aim.jump = false
    this.call = { ball: null, pocket: null }
  }

  protected abstract settle(setup: Setup): void

  canPlace(id: number, point: Point) {
    return !this.rolling && !!this.balls[id] && canPlace(this.balls, id, point, this.table)
  }

  place(id: number, point: Point) {
    if (!this.canPlace(id, point)) return false
    this.balls[id] = ball(id, point.x, point.z)
    return true
  }
}
