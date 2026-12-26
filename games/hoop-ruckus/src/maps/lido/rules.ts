import type { Match } from '../../simulation/match.ts'
import type { Player } from '../../simulation/player.ts'
import { Venue, type Spot } from '../venue.ts'

export const drainRadius = 1
// Seconds of gurgling before the drain erupts, and how long the jet lasts.
const warning = 1.6
const jet = 1.2
// Metres a runner can cover on wet tiles before their feet go.
const footing = 1.4

// Water spreading from an inlet in the far wall. `size` is its reach in metres,
// and `left` the seconds until the inlet closes and it drains away.
export interface Flood { x: number; z: number; size: number; left: number }

// A drain that erupts at mid-court, and inlets that flood patches of the floor.
export class Lido extends Venue {
  drain: 'quiet' | 'gurgling' | 'erupting' = 'quiet'
  // Seconds left in the drain's current phase.
  left: number
  readonly floods: readonly Flood[] = [-3.6, 3.6].map(x => ({ x, z: -3.6, size: 0, left: 0 }))

  private untilFlood: number

  constructor(seed: number) {
    super(seed)
    this.left = this.random.between(13, 20)
    this.untilFlood = this.random.between(9, 16)
  }

  override calm() {
    this.drain = 'quiet'
    this.left = this.random.between(13, 20)
    for (const flood of this.floods) flood.left = flood.size = 0
  }

  // Puddles are wider along the court than across it.
  override slick({ x, z }: Spot) {
    return this.floods.some(flood => flood.size > 0.4 && Math.hypot((x - flood.x) / 1.3, z - flood.z) < flood.size)
  }

  override danger(_player: Player) {
    return this.drain === 'quiet' ? null : { x: 0, z: 0, reach: 2.2 }
  }

  override step(match: Match, dt: number) {
    this.left -= dt
    if (this.left <= 0) {
      if (this.drain === 'quiet') {
        this.drain = 'gurgling'
        this.left = warning
        match.cue('gurgle', { x: 0, y: 0, z: 0 })
      } else if (this.drain === 'gurgling') {
        this.drain = 'erupting'
        this.left = jet
        match.cue('geyser', { x: 0, y: 0, z: 0 })
      } else {
        this.drain = 'quiet'
        this.left = this.random.between(14, 24)
      }
    }
    if (this.drain === 'erupting') this.erupt(match)

    this.untilFlood -= dt
    if (this.untilFlood <= 0) {
      this.untilFlood = this.random.between(17, 26)
      const flood = this.floods[this.random.next() < 0.5 ? 0 : 1]!
      flood.left = this.random.between(8, 11)
      match.cue('flood', { x: flood.x, y: 0.4, z: -5.9 })
    }
    for (const flood of this.floods) {
      flood.left = Math.max(0, flood.left - dt)
      flood.size = Math.max(0, Math.min(2.3, flood.size + (flood.left ? 0.9 : -0.6) * dt))
    }

    for (const player of match.players) {
      if (!player.running || !this.slick(player)) {
        player.slide = 0
        continue
      }
      player.slide += Math.hypot(player.vx, player.vz) * dt
      if (player.slide > footing) match.slip(player)
    }
  }

  // Everything over the drain goes up with the water.
  private erupt(match: Match) {
    for (const player of match.players) {
      const fixed = player.action === 'dunk' || player.action === 'hang' || player.action === 'grab'
      // Once is enough: someone just launched is still low for a few steps.
      if (fixed || player.soaring || player.y > 0.9 || player.distance({ x: 0, z: 0 }) > drainRadius) continue
      player.blast(13)
      match.cue('launch', player)
    }

    const { ball } = match
    if (!match.holder && ball.y < 1.6 && Math.hypot(ball.x, ball.z) < drainRadius) {
      ball.vy = 11
      ball.touched = true
    }
    for (const hoop of match.hoops) {
      if (hoop.loose && hoop.y < 0.8 && Math.hypot(hoop.x, hoop.z) < drainRadius) {
        hoop.vy = 9.5
        hoop.vx += this.random.between(-2, 2)
        hoop.vz += this.random.between(-2, 2)
      }
    }
  }
}
