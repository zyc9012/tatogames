import { ballRadius } from '../../simulation/ball.ts'
import type { Match } from '../../simulation/match.ts'
import type { Input, Player } from '../../simulation/player.ts'
import { Venue } from '../venue.ts'

// The pendulum hangs from the roof and swings along the court, behind the middle of it.
// Heights and lengths are in metres, and `reach` is its widest swing in radians.
export const pendulum = { pivot: 9.5, length: 8.55, reach: 0.625, track: -2.6, bob: 0.58 }
// Seconds there and back.
const beat = 4.6
// Readings of the match clock at which the bell strikes, and seconds of warning.
const hours = [60, 30]
const warning = 1.4

// A clock tower. The bell shakes everyone with their feet on the floor when the match
// clock reaches a minute or a half, and the pendulum bowls over whoever is in its lane.
export class Loft extends Venue {
  // Radians from hanging straight down, positive towards +x.
  angle = -pendulum.reach
  private clock = 0
  private due = [...hours]
  private warned = false
  // Seconds until the next strike.
  private countdown = Infinity

  override calm() {
    this.clock = 0
    this.due = [...hours]
    this.warned = false
    this.countdown = Infinity
  }

  // Where the weight will be, and its speed along the court in m/s.
  bob(ahead = 0) {
    const turn = (this.clock + ahead) * 2 * Math.PI / beat
    const angle = -pendulum.reach * Math.cos(turn)
    return {
      angle,
      x: pendulum.length * Math.sin(angle), y: pendulum.pivot - pendulum.length * Math.cos(angle),
      speed: pendulum.length * Math.cos(angle) * pendulum.reach * Math.sin(turn) * 2 * Math.PI / beat,
    }
  }

  override step(match: Match, dt: number) {
    const half = Math.floor(this.clock * 2 / beat)
    this.clock += dt
    const { angle, x, y, speed } = this.bob()
    this.angle = angle
    if (Math.floor(this.clock * 2 / beat) !== half) match.cue('tock', { x, y, z: pendulum.track })

    for (const player of match.players) {
      if (!player.standing || player.shield > 0 || player.leap || player.action === 'grab' || Math.abs(speed) < 1.5) continue
      const level = player.y < y + 0.5 && player.y + player.traits.height > y - pendulum.bob
      if (level && Math.abs(player.x - x) < 0.85 && Math.abs(player.z - pendulum.track) < 0.72) match.floor(player, Math.sign(speed) * Math.PI / 2, 6.5)
    }

    const { ball } = match
    if (!match.holder && !ball.leg && Math.hypot(ball.x - x, ball.y - y, ball.z - pendulum.track) < pendulum.bob + ballRadius) {
      ball.vx = speed * 1.15 || Math.sign(ball.x - x) * 3
      ball.vy = Math.max(ball.vy, 2.5)
      ball.x = x + Math.sign(ball.vx) * (pendulum.bob + ballRadius + 0.02)
      ball.touched = true
      match.cue('wall', ball, Math.abs(ball.vx))
    }

    this.toll(match)
  }

  private toll(match: Match) {
    const next = this.due[0]
    this.countdown = next === undefined || match.overtime ? Infinity : match.clock - next
    if (this.countdown === Infinity) return
    // A shorter half may start below a mark, which then does not count.
    if (this.countdown < -1) {
      this.due.shift()
      return
    }

    if (!this.warned && this.countdown <= warning) {
      this.warned = true
      match.cue('chime', { x: 0, y: 0, z: 0 })
    }
    if (this.countdown > 0) return
    this.due.shift()
    this.warned = false
    match.cue('strike', { x: 0, y: 0, z: 0 })
    for (const player of match.players) {
      if (player.y < 0.12 && player.standing && !player.shield) match.rock(player, player.facing + Math.PI, 1.2)
    }
  }

  override brace() {
    return this.countdown > 0.04 && this.countdown < 0.34
  }

  override danger(player: Player) {
    if (Math.abs(player.z - pendulum.track) > 1.5) return null
    const close = [0, 0.25, 0.5].some(t => {
      const { x, y } = this.bob(t)
      return y < 2.5 && Math.abs(player.x - x) < 1.8
    })
    // Straight above or below it on the court, so that the way out is across its lane.
    return close ? { x: player.x, z: pendulum.track, reach: 1.5 } : null
  }

  override wait(player: Player, input: Input) {
    const gap = player.z - pendulum.track
    if (Math.abs(gap) < 0.75 || Math.abs(gap) > 1.9 || input.z * gap >= 0) return false
    return [0.15, 0.35, 0.55].some(t => {
      const { x, y } = this.bob(t)
      return y < 2.5 && Math.abs(player.x - x) < 1.6
    })
  }
}
