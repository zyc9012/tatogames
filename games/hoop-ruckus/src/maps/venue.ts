import type { Side } from '../simulation/court.ts'
import type { Cue, Match } from '../simulation/match.ts'
import type { Input, Player } from '../simulation/player.ts'
import { Random } from '../simulation/random.ts'

export interface Spot { x: number; z: number }

// The rules of one court: whatever moves, blows or falls there. This base class is
// a plain court where nothing happens, and each real one overrides what it needs.
export class Venue {
  // Kept apart from the match's own dice, so a court never changes how a shot falls.
  protected random: Random

  constructor(seed: number) {
    this.random = new Random(seed ^ 0x9e3779b9)
  }

  // Air pushing on a free ball, in m/s².
  readonly wind: Spot = { x: 0, z: 0 }
  // How hard it is to see, from 0 to 1.
  murk = 0

  // Settles everything for a tip-off.
  calm() {}
  // Metres a runner can cover on a slick patch before their feet go.
  protected trip(match: Match, dt: number, footing = 1.4) {
    for (const player of match.players) {
      if (!player.running || !this.slick(player)) {
        player.slide = 0
        continue
      }
      player.slide += Math.hypot(player.vx, player.vz) * dt
      if (player.slide > footing) match.slip(player)
    }
  }

  // Moves the court on, after the players and the ball have moved.
  step(_match: Match, _dt: number) {}
  // Told about everything that happens in the match.
  hear(_cue: Cue, _match: Match) {}

  // A player pressing jump or shoot from the floor. Returns true to take over the jump.
  jump(_match: Match, _player: Player) { return false }
  // A player coming down at a speed in m/s.
  land(_match: Match, _player: Player, _speed: number) {}

  // Whether runners lose their footing here.
  slick(_at: Spot) { return false }
  // Whether a side has to keep its hands to itself for now.
  hushed(_side: Side) { return false }
  // Extra points for a basket thrown from here.
  bonus(_from: Spot) { return 0 }

  // What computer players know about the court: a place to keep clear of, whether to
  // wait before going the way they want, whether a pass would be stopped, and a spot
  // worth shooting from.
  danger(_player: Player): (Spot & { reach: number }) | null { return null }
  wait(_player: Player, _input: Input) { return false }
  screened(_from: Spot, _to: Spot) { return false }
  prize(_player: Player): Spot | null { return null }
  // Whether a jump right now would spare them a shaking.
  brace(_player: Player) { return false }
  // Whether jumping from here goes much higher than usual.
  springs(_player: Player) { return false }
}
