import { ballRadius } from '../../simulation/ball.ts'
import { heading } from '../../simulation/court.ts'
import type { Match } from '../../simulation/match.ts'
import type { Player } from '../../simulation/player.ts'
import { Venue, type Spot } from '../venue.ts'

// Radius of the spotlight, and half the width of a trapdoor, in metres.
export const beam = 1.5
export const hatch = 0.72
// Extra points for a basket thrown from the light, and how fast the light travels.
const applause = 2
const glide = 2.2
// Seconds a trapdoor rattles before it opens, and how long it stays open.
const rattle = 1.4
const gape = 1.5

// A stage with a wandering spotlight that pays extra, and three trapdoors. Whatever
// falls through one is thrown back up out of another.
export class Playhouse extends Venue {
  readonly light: Spot = { x: 4.5, z: 1.5 }
  readonly doors: readonly Spot[] = [{ x: -4.4, z: 3 }, { x: 0, z: -3.3 }, { x: 4.4, z: 3 }]
  state: 'shut' | 'rattling' | 'open' = 'shut'
  // Which door opens this time, and which one throws things out.
  entry = 0
  exit = 2

  private aim: Spot = { x: 4.5, z: 1.5 }
  // Seconds the light stays where it is, and until the doors' next change.
  private rest = 5
  private left = 8

  override calm() {
    this.state = 'shut'
    this.left = this.random.between(7, 10)
  }

  override step(match: Match, dt: number) {
    const { light, aim } = this
    const gap = Math.hypot(aim.x - light.x, aim.z - light.z)
    if (gap > 0.01) {
      const share = Math.min(1, glide * dt / gap)
      light.x += (aim.x - light.x) * share
      light.z += (aim.z - light.z) * share
    } else {
      this.rest -= dt
      if (this.rest <= 0) {
        // The two ends take turns, so that neither side is left in the dark.
        this.rest = this.random.between(4.5, 7)
        this.aim = { x: -Math.sign(aim.x) * this.random.between(2.6, 6.4), z: this.random.between(-3.4, 3.4) }
      }
    }

    this.left -= dt
    if (this.left <= 0) this.turn(match)
    if (this.state === 'open') this.swallow(match)
  }

  private turn(match: Match) {
    if (this.state === 'shut') {
      this.state = 'rattling'
      this.left = rattle
      this.entry = Math.floor(this.random.next() * 3)
      this.exit = (this.entry + 1 + Math.floor(this.random.next() * 2)) % 3
    } else if (this.state === 'rattling') {
      this.state = 'open'
      this.left = gape
    } else {
      this.state = 'shut'
      this.left = this.random.between(7, 11)
      return
    }
    match.cue(this.state === 'open' ? 'trap' : 'rattle', { ...this.doors[this.entry]!, y: 0 })
  }

  private swallow(match: Match) {
    const from = this.doors[this.entry]!
    const to = this.doors[this.exit]!
    const over = (thing: Spot) => Math.max(Math.abs(thing.x - from.x), Math.abs(thing.z - from.z)) < hatch

    for (const player of match.players) {
      const busy = player.action === 'dunk' || player.action === 'hang' || player.action === 'grab' || player.action === 'charge'
      if (busy || player.y > 0.05 || !over(player)) continue
      match.cue('vanish', { ...from, y: 0 })
      Object.assign(player, { x: to.x, z: to.z, vx: 0, vz: 0 })
      player.blast(10.6)
      match.cue('launch', player)
    }

    const { ball } = match
    if (!match.holder && !ball.leg && ball.y < ballRadius + 0.15 && over(ball)) {
      match.cue('vanish', { ...from, y: 0 })
      Object.assign(ball, { x: to.x, z: to.z, vx: this.random.between(-1.5, 1.5), vy: 9, vz: this.random.between(-1.5, 1.5), touched: true })
    }
    for (const hoop of match.hoops) {
      if (hoop.loose && hoop.y < 0.1 && over(hoop)) Object.assign(hoop, { x: to.x, z: to.z, vx: 0, vy: 9, vz: 0 })
    }
  }

  override bonus({ x, z }: Spot) {
    return Math.hypot(x - this.light.x, z - this.light.z) < beam ? applause : 0
  }

  override prize(player: Player) {
    return Math.sign(this.light.x) === heading(player.side) && player.distance(this.light) < 4.5 ? this.light : null
  }

  override danger(player: Player) {
    if (this.state === 'shut') return null
    // Coming up nearer the hoops is a trip worth taking.
    const from = this.doors[this.entry]!
    const closer = (this.doors[this.exit]!.x - from.x) * heading(player.side) > 0
    return closer ? null : { ...from, reach: hatch + 0.8 }
  }
}
