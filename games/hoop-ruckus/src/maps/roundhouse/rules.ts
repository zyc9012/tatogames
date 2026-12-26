import { ballRadius } from '../../simulation/ball.ts'
import type { Match } from '../../simulation/match.ts'
import type { Player } from '../../simulation/player.ts'
import { Venue, type Spot } from '../venue.ts'

// Radius of the turntable, in metres.
export const table = 3.5
// Seconds of bell before it moves, and seconds for half a turn.
const warning = 1.5
const turning = 4.2
// Seconds of hissing before a vent blows, how long it blows, and how far it reaches.
const hiss = 1
const blow = 0.9
export const steam = 1.35

export interface Vent extends Spot { state: 'quiet' | 'hissing' | 'blowing'; left: number }

// An engine shed with a turntable at mid-court that swings half way round with whatever
// is on it, and two vents that throw people off their stride.
export class Roundhouse extends Venue {
  state: 'still' | 'warning' | 'turning' = 'still'
  // How far round the table has gone, in radians about the vertical.
  angle = 0
  readonly vents: readonly Vent[] = [{ x: -6.3, z: 3.4 }, { x: 6.3, z: -3.4 }].map((spot, i) => ({ ...spot, state: 'quiet', left: 9 + i * 5 }))

  private left = 9
  private way = 1

  override calm() {
    this.state = 'still'
    this.left = this.random.between(7, 11)
    for (const vent of this.vents) Object.assign(vent, { state: 'quiet', left: this.random.between(8, 16) })
  }

  override step(match: Match, dt: number) {
    this.left -= dt
    if (this.state === 'turning') {
      // Eases in and out, and adds up to exactly half a turn.
      const done = 1 - Math.max(0, this.left) / turning
      this.swing(match, this.way * Math.PI / turning * (1 - Math.cos(2 * Math.PI * done)) * dt)
    }
    if (this.left <= 0) {
      if (this.state === 'still') {
        this.state = 'warning'
        this.left = warning
        this.way = this.random.next() < 0.5 ? -1 : 1
        match.cue('bell', { x: 0, y: 0, z: 0 })
      } else if (this.state === 'warning') {
        this.state = 'turning'
        this.left = turning
        match.cue('turn', { x: 0, y: 0, z: 0 })
      } else {
        this.state = 'still'
        this.left = this.random.between(9, 14)
      }
    }

    for (const vent of this.vents) this.vent(match, vent, dt)
  }

  // Carries everything standing or lying on the table round with it.
  private swing(match: Match, by: number) {
    this.angle += by
    const [cos, sin] = [Math.cos(by), Math.sin(by)]
    const carry = (thing: { x: number; z: number; vx: number; vz: number }) => {
      if (Math.hypot(thing.x, thing.z) > table) return false
      const { x, z, vx, vz } = thing
      Object.assign(thing, { x: x * cos + z * sin, z: z * cos - x * sin, vx: vx * cos + vz * sin, vz: vz * cos - vx * sin })
      return true
    }

    for (const player of match.players) if (player.y === 0 && carry(player)) player.facing += by
    if (!match.holder && !match.ball.leg && match.ball.y < ballRadius + 0.06) carry(match.ball)
    for (const hoop of match.hoops) if (hoop.loose && hoop.y < 0.1) carry(hoop)
  }

  private vent(match: Match, vent: Vent, dt: number) {
    vent.left -= dt
    if (vent.left <= 0) {
      if (vent.state === 'quiet') {
        vent.state = 'hissing'
        vent.left = hiss
        match.cue('hiss', { x: vent.x, y: 0, z: vent.z })
      } else if (vent.state === 'hissing') {
        vent.state = 'blowing'
        vent.left = blow
        match.cue('steam', { x: vent.x, y: 0, z: vent.z })
      } else {
        vent.state = 'quiet'
        vent.left = this.random.between(10, 18)
      }
    }
    if (vent.state !== 'blowing') return

    for (const player of match.players) {
      if (!player.standing || player.shield > 0 || player.y > 1.4 || player.distance(vent) > steam) continue
      match.rock(player, player.distance(vent) < 0.05 ? player.facing : Math.atan2(player.x - vent.x, player.z - vent.z), 6)
      match.cue('hit', player, 3)
    }
    const { ball } = match
    if (!match.holder && !ball.leg && ball.y < 1 && Math.hypot(ball.x - vent.x, ball.z - vent.z) < steam) ball.vy = 7
  }

  override danger(player: Player) {
    const vent = this.vents.find(({ state, x, z }) => state !== 'quiet' && player.distance({ x, z }) < steam + 0.7)
    return vent ? { x: vent.x, z: vent.z, reach: steam + 0.7 } : null
  }
}
