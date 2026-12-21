import { Game, type Discipline, type Setup } from './game.ts'
import { nineOrder } from './nine-ball.ts'
import { ball, rack, respot, Simulation } from './physics.ts'
import { cueInD, snookerRack } from './snooker-table.ts'
import type { Point } from './table.ts'

export class Practice extends Game {
  result: 'scratch' | 'made' | 'missed' | 'clear' | null = null

  constructor(discipline: Discipline = 'eight') {
    super(discipline, discipline === 'snooker' ? snookerRack() : discipline === 'nine' ? rack(nineOrder()) : rack())
  }

  override strike(speed: number, spinStrength?: number) {
    super.strike(speed, spinStrength)
    this.result = null
  }

  protected settle({ call }: Setup) {
    const { ball, pocket } = call
    if (ball !== null && pocket !== null) {
      this.result = this.balls[ball]!.pocket === pocket ? 'made' : 'missed'
    }

    if (this.cue.pocket !== null) {
      this.balls[0] = this.table.snooker ? cueInD(this.balls) : respot(this.balls)
      this.result = 'scratch'
    } else if (!this.result && this.balls.slice(1).every(b => b.pocket !== null)) {
      this.result = 'clear'
    }
  }

  undo() {
    if (!this.previous) return

    this.simulation = new Simulation(this.previous.balls, this.table)
    this.aim = this.previous.aim
    this.call = this.previous.automatic ? { ball: null, pocket: null } : this.previous.call
    this.previous = this.result = null
    this.shots--
    this.speed = 0
  }

  override place(id: number, point: Point) {
    if (!super.place(id, point)) return false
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
