import { ball, canPlace, defaultSpinStrength, Simulation, type Ball, type Hit } from './physics.ts'
import { aim, limitSpin, type Aim } from './stroke.ts'
import type { Point } from './table.ts'

export interface Call {
  ball: number | null
  pocket: number | null
}

export interface Setup {
  balls: Ball[]
  aim: Aim
  call: Call
}

export abstract class Game {
  simulation = new Simulation()
  aim = aim()
  call: Call = { ball: null, pocket: null }
  previous: Setup | null = null
  shots = 0
  speed = 0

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

  // The eye, follow-through and tip indicator stay at the stroke origin during play.
  get shotOrigin() {
    return this.rolling ? this.previous!.balls[0]! : this.cue
  }

  // Turning or moving the ball can free the selected tip without another adjustment.
  shotAim(cue: Point = this.shotOrigin) {
    const { aim } = this
    return { ...aim, ...limitSpin(cue, aim.angle, aim.side, aim.top) }
  }

  strike(speed: number, spinStrength = defaultSpinStrength) {
    if (!this.canStrike) throw new Error('Shot is not ready')

    const { balls, aim, call } = this
    const { angle, side, top } = this.shotAim()
    const setup = structuredClone({ balls, aim, call })
    this.simulation.strike({ angle, speed, side, top, spinStrength })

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
    this.aim.side = this.aim.top = 0
    this.call = { ball: null, pocket: null }
  }

  protected abstract settle(setup: Setup): void

  canPlace(id: number, point: Point) {
    return !this.rolling && canPlace(this.balls, id, point)
  }

  place(id: number, point: Point) {
    if (!this.canPlace(id, point)) return false
    this.balls[id] = ball(id, point.x, point.z)
    return true
  }
}
