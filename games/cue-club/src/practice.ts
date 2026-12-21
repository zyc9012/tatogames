import { ball, canPlace, defaultSpinStrength, respot, Simulation, type Ball, type Hit } from './physics.ts'
import { aim, type Aim } from './stroke.ts'
import type { Point } from './table.ts'

export interface Call {
  ball: number | null
  pocket: number | null
}

interface Setup {
  balls: Ball[]
  aim: Aim
  call: Call
}

export class Practice {
  simulation = new Simulation()
  aim = aim()
  call: Call = { ball: null, pocket: null }
  previous: Setup | null = null
  result: 'scratch' | 'made' | 'missed' | 'clear' | null = null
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

  strike(speed: number, spinStrength = defaultSpinStrength) {
    const { balls, aim, call } = this
    this.previous = structuredClone({ balls, aim, call })

    this.simulation.strike({ angle: aim.angle, speed, side: aim.side, top: aim.top, spinStrength })

    this.result = null
    this.speed = speed
    this.shots++
  }

  advance(seconds: number, onHit: (hit: Hit) => void) {
    if (!this.rolling) return
    this.simulation.advance(seconds, onHit)
    if (this.rolling) return

    const { ball, pocket } = this.call
    if (ball !== null && pocket !== null) {
      this.result = this.balls[ball]!.pocket === pocket ? 'made' : 'missed'
    }

    if (this.cue.pocket !== null) {
      this.balls[0] = respot(this.balls)
      this.result = 'scratch'
    } else if (!this.result && this.balls.slice(1).every(b => b.pocket !== null)) {
      this.result = 'clear'
    }

    this.aim.side = this.aim.top = 0
    this.call = { ball: null, pocket: null }
  }

  undo() {
    if (!this.previous) return

    this.simulation = new Simulation(this.previous.balls)
    this.aim = this.previous.aim
    this.call = this.previous.call
    this.previous = this.result = null
    this.shots--
    this.speed = 0
  }

  place(id: number, point: Point) {
    if (this.rolling || !canPlace(this.balls, id, point)) return false

    this.balls[id] = ball(id, point.x, point.z)
    this.result = null
    return true
  }

  remove(id: number) {
    if (!id || this.rolling) return

    const object = this.balls[id]!
    object.pocket = 0
    object.fall = 1
    this.result = null
    if (this.call.ball === id) this.call = { ball: null, pocket: null }
  }

  straight() {
    for (const b of this.balls.slice(1)) this.remove(b.id)

    this.balls[0] = ball(0, -0.32, 0)
    this.balls[1] = ball(1, 0.18, 0)
    this.aim.angle = Math.PI / 2
  }
}
