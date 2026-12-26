import type { Hoop } from '../../simulation/hoops.ts'
import type { Match } from '../../simulation/match.ts'
import type { Player } from '../../simulation/player.ts'
import { Venue, type Spot } from '../venue.ts'

// Seconds for vines to close a hoop, and how long they hold if nobody tears them off.
const growing = 3
const holding = 14
// Radius of a lily pad in metres, and seconds it stays folded after someone uses it.
export const padSize = 0.9
const folded = 6

export interface Pad extends Spot { left: number; lure: boolean }

// Humid enough that the plants join in. Vines shut hoops until something knocks them
// off, and lily pads throw up anyone who jumps from them.
export class Glasshouse extends Venue {
  readonly pads: readonly Pad[] = [{ x: 6.1, z: 2.9 }, { x: -6.1, z: -2.9 }].map(spot => ({ ...spot, left: 0, lure: true }))
  // Hoops with something growing on them, and the seconds until it withers.
  private grown = new Map<Hoop, number>()
  private left = 8

  override calm() {
    this.grown.clear()
    this.left = this.random.between(6, 9)
    for (const pad of this.pads) pad.left = 0
  }

  override step(match: Match, dt: number) {
    this.left -= dt
    if (this.left <= 0) {
      this.left = this.random.between(9, 13)
      // One at each end at a time, so that neither side is worse off.
      for (const side of [0, 1] as const) {
        const open = match.stack(side).filter(hoop => hoop.vine === 0)
        const hoop = open[Math.floor(this.random.next() * open.length)]
        if (!hoop) continue
        this.grown.set(hoop, growing + holding)
        match.cue('sprout', hoop)
      }
    }

    for (const [hoop, left] of this.grown) {
      const shut = left < holding
      // Carried off, dunked on or knocked open.
      if (!hoop.perch || (shut && hoop.vine < 1) || left <= dt) {
        if (hoop.vine > 0 || shut) match.cue('torn', hoop)
        hoop.vine = 0
        this.grown.delete(hoop)
        continue
      }
      this.grown.set(hoop, left - dt)
      hoop.vine = Math.min(1, hoop.vine + dt / growing)
      if (hoop.vine > 1 - 1e-6) hoop.vine = 1
    }

    for (const pad of this.pads) {
      if (pad.left <= 0) continue
      pad.left -= dt
      if (pad.left <= 0) pad.lure = this.random.next() < 0.6
    }
  }

  private under(player: Player) {
    return this.pads.find(pad => pad.left <= 0 && player.distance(pad) < padSize)
  }

  override jump(match: Match, player: Player) {
    const pad = this.under(player)
    if (!pad) return false
    pad.left = folded
    player.blast(12.2)
    match.cue('launch', player)
    return true
  }

  override springs(player: Player) {
    return this.under(player) !== undefined
  }

  override prize(player: Player) {
    return this.pads.find(pad => pad.left <= 0 && pad.lure && player.distance(pad) < 3.6 && Math.sign(pad.x) === (player.side === 0 ? 1 : -1)) ?? null
  }
}
