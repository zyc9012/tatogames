import { ballRadius } from '../../simulation/ball.ts'
import { other, type Side } from '../../simulation/court.ts'
import type { Cue, CueType, Match } from '../../simulation/match.ts'
import { playerRadius, type Player } from '../../simulation/player.ts'
import { Venue, type Spot } from '../venue.ts'

// How much of the readers' patience each sound uses up.
const loudness: Partial<Record<CueType, number>> = {
  hit: 0.075, slam: 0.13, dunk: 0.09, cannonball: 0.2, stomp: 0.11, clank: 0.05, loose: 0.05, bag: 0.12, toll: 0.3, topple: 0.2,
}
// Patience regained each second, and how long the lights stay out.
const recovery = 0.022
const dark = 7

// Size of a tower of books, how fast someone must be thrown at it to bring it down, and
// how long until it is stacked again. Runners always bring it down and walkers never do.
export const tower = { radius: 0.46, height: 1.5 }
const nudge = 5
const tidying = 9
const scatter = 1

export interface Tower extends Spot { left: number; way: number }

// A library that will only put up with so much. Every shove and dunk adds to the noise,
// and when it boils over the lights go out and whoever caused it must keep their hands
// to themselves. Two towers of books stand on the floor until somebody runs into them.
export class Library extends Venue {
  // From 0 for silence to 1 for the last straw.
  noise = 0
  // Seconds of darkness left, and the side that was told off.
  left = 0
  told: Side | null = null
  readonly towers: readonly Tower[] = [{ x: -3, z: -3.6 }, { x: 3, z: 3.6 }].map(spot => ({ ...spot, left: 0, way: 0 }))

  override calm() {
    this.noise = this.left = this.murk = 0
    this.told = null
    for (const pile of this.towers) pile.left = 0
  }

  override hear({ type, player }: Cue, match: Match) {
    const loud = loudness[type]
    if (!loud || this.left > 0 || !match.live) return
    this.noise += loud
    if (this.noise < 1) return

    // A hit is reported by the one who took it, but the other side made the noise.
    const victim = type === 'hit' || type === 'slam'
    this.told = player ? victim ? other(player.side) : player.side : null
    this.noise = 0
    this.left = dark
    match.cue('shush', { x: 0, y: 0, z: 0 }, this.told ?? -1)
  }

  override hushed(side: Side) {
    return this.left > 0 && side === this.told
  }

  override step(match: Match, dt: number) {
    this.noise = Math.max(0, this.noise - recovery * dt)
    if (this.left > 0) {
      this.left -= dt
      if (this.left <= 0) match.cue('lights', { x: 0, y: 0, z: 0 })
    }
    this.murk += ((this.left > 0 ? 1 : 0) - this.murk) * (1 - Math.exp(-5 * dt))

    for (const pile of this.towers) {
      if (pile.left > 0) pile.left -= dt
      else this.stand(match, pile)
    }
    this.trip(match, dt, 0.9)
  }

  // Keeps people and the ball out of a standing tower, or brings it down.
  private stand(match: Match, pile: Tower) {
    const reach = tower.radius + playerRadius
    for (const player of match.players) {
      const distance = player.distance(pile)
      if (player.y > tower.height || distance >= reach) continue
      const speed = Math.hypot(player.vx, player.vz)
      if (speed > (player.running ? 3.5 : nudge) || player.action === 'attack' || player.action === 'charge') {
        this.topple(match, pile, Math.atan2(player.vx, player.vz))
        return
      }
      const away = distance || 1
      player.x = pile.x + (player.x - pile.x) / away * reach
      player.z = pile.z + ((player.z - pile.z) || 0.01) / away * reach
    }

    const { ball } = match
    const gap = Math.hypot(ball.x - pile.x, ball.z - pile.z)
    if (match.holder || ball.leg || ball.y > tower.height + ballRadius || gap >= tower.radius + ballRadius || gap < 1e-4) return
    const [nx, nz] = [(ball.x - pile.x) / gap, (ball.z - pile.z) / gap]
    const into = ball.vx * nx + ball.vz * nz
    if (into >= 0) return
    if (into < -9) {
      this.topple(match, pile, Math.atan2(ball.vx, ball.vz))
      return
    }
    ball.vx -= 1.6 * into * nx
    ball.vz -= 1.6 * into * nz
    ball.touched = true
    match.cue('wall', ball, -into)
  }

  private topple(match: Match, pile: Tower, way: number) {
    pile.left = tidying
    pile.way = way
    match.cue('topple', { x: pile.x, y: 0, z: pile.z })
    // Books land on anyone standing on the far side.
    const spot = { x: pile.x + Math.sin(way) * 1.1, z: pile.z + Math.cos(way) * 1.1 }
    for (const player of match.players) {
      if (player.standing && player.y < 0.5 && !player.shield && player.distance(spot) < 0.8) match.rock(player, way, 3)
    }
  }

  // Loose books slide about underfoot.
  override slick({ x, z }: Spot) {
    return this.towers.some(pile => pile.left > 0 && Math.hypot(x - pile.x - Math.sin(pile.way) * 0.7, z - pile.z - Math.cos(pile.way) * 0.7) < scatter)
  }

  override danger(player: Player) {
    const pile = this.towers.find(pile => pile.left <= 0 && player.distance(pile) < 1.15)
    return pile ? { x: pile.x, z: pile.z, reach: 1.15 } : null
  }
}
