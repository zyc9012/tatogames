import { Game, type Discipline, type Setup } from './game.ts'
import { nineOrder } from '../rules/nine-ball.ts'
import { ball, rack, respot, Simulation, type Ball } from '../simulation/physics.ts'
import { cueInD, snookerRack } from '../rules/snooker-balls.ts'
import { aim } from '../simulation/stroke.ts'
import type { Point } from '../simulation/table.ts'

function practiceRack(discipline: Discipline) {
  if (discipline === 'snooker') return snookerRack()
  return discipline === 'nine' ? rack(nineOrder()) : rack()
}

function objectOnTable(b: Ball) {
  return b.id !== 0 && b.pocket === null
}

export class Practice extends Game {
  result: 'scratch' | 'made' | 'missed' | 'clear' | null = null

  constructor(discipline: Discipline = 'eight') {
    super(discipline, practiceRack(discipline))
  }

  override strike(speed: number, spinStrength?: number) {
    super.strike(speed, spinStrength)
    this.result = null
  }

  protected settle({ balls: before, call }: Setup) {
    // A cue-only drill starts empty. Only a shot that removed the last object ball clears the table.
    if (!this.balls.some(objectOnTable) && before.some(objectOnTable)) {
      this.simulation = new Simulation(practiceRack(this.discipline), this.table)
      this.aim = aim()
      this.shots = this.speed = 0
      this.result = 'clear'
      return
    }

    const { ball, pocket } = call
    if (ball !== null && pocket !== null) {
      this.result = this.balls[ball]!.pocket === pocket ? 'made' : 'missed'
    }

    if (this.cue.pocket !== null) {
      this.balls[0] = this.table.snooker ? cueInD(this.balls) : respot(this.balls)
      this.result = 'scratch'
    }
  }

  undo() {
    if (!this.previous) return

    this.simulation = new Simulation(this.previous.balls, this.table)
    this.aim = this.previous.aim
    this.call = this.previous.automatic ? { ball: null, pocket: null } : this.previous.call
    // The final shot can still be retried after the new rack has reset the counter.
    this.shots = this.previous.shots
    this.previous = this.result = null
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
