import { ballRadius } from '../../simulation/ball.ts'
import type { Match } from '../../simulation/match.ts'
import type { Player } from '../../simulation/player.ts'
import { Venue } from '../venue.ts'

// Metres from the middle that count as being out at one end.
const outer = 4.2

// A floating dance floor. It leans towards the weight on it, and a heavy landing at one
// end throws up whoever is standing at the other.
export class Pontoon extends Venue {
  // From -1 to 1, positive when the +x end is lower.
  lean = 0
  private tipping = 0

  override calm() {
    this.lean = this.tipping = 0
  }

  override step(match: Match, dt: number) {
    const load = match.players.reduce((sum, player) => sum + (1 + 0.25 * player.traits.power) * player.x, 0)
    const rest = Math.min(1, Math.max(-1, load / 46))
    this.tipping += ((rest - this.lean) * 5 - this.tipping * 2.4) * dt
    this.lean += this.tipping * dt

    // Whatever lies loose rolls downhill, and people drift a little.
    const { ball } = match
    if (!match.holder && !ball.leg && ball.y < ballRadius + 0.06) ball.vx += this.lean * 2.6 * dt
    for (const hoop of match.hoops) if (hoop.loose && hoop.y < 0.1) hoop.vx += this.lean * 3.4 * dt
    for (const player of match.players) if (player.y === 0) player.x += this.lean * 0.32 * dt
  }

  override land(match: Match, player: Player, speed: number) {
    // A stomp from anyone will do it, and so will a big player dropping off a rim.
    const heavy = speed > 10.8 || (speed > 9 && player.traits.power >= 4)
    if (!heavy || Math.abs(player.x) < outer) return

    const side = Math.sign(player.x)
    this.tipping += side * 2.6
    match.cue('seesaw', { x: -side * 8, y: 0, z: 0 }, side)
    for (const other of match.players) {
      if (other.x * -side < outer || other.y > 0 || !other.standing || other.action === 'grab') continue
      other.blast(9.5)
      match.cue('launch', other)
    }
  }
}
