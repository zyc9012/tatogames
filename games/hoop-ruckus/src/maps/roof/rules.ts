import { ballRadius } from '../../simulation/ball.ts'
import { halfWidth } from '../../simulation/court.ts'
import type { Match } from '../../simulation/match.ts'
import { Venue, type Spot } from '../venue.ts'

// Seconds the washing stirs before a gust arrives.
const warning = 1.3
// Metres per second squared at full strength.
const strength = 2.9

// Half the width of a sheet, and the heights of its hem and its line.
export const sheetSize = { half: 1.15, bottom: 0.45, top: 2.35 }

// Washing on a pulley line across the court. `z` is the middle of the sheet.
export interface Sheet { x: number; z: number; phase: number }

// A roof with nothing to stop the wind. Gusts bend shots, and sheets slide across the
// court and stop anything thrown flat.
export class Roof extends Venue {
  state: 'calm' | 'stirring' | 'gusting' = 'calm'
  // Direction of the present or coming gust, and its strength now from 0 to 1.
  readonly way: Spot = { x: 1, z: 0 }
  force = 0
  readonly sheets: readonly Sheet[] = [{ x: -3.5, z: 0, phase: 0 }, { x: 3.5, z: 0, phase: Math.PI }]

  private left = 8
  private clock = 0
  private before: Spot = { x: 0, z: 0 }

  override calm() {
    this.state = 'calm'
    this.left = this.random.between(6, 10)
    this.force = this.wind.x = this.wind.z = 0
  }

  override step(match: Match, dt: number) {
    this.left -= dt
    if (this.left <= 0) this.turn(match)

    const wanted = this.state === 'gusting' ? 1 : 0
    this.force += (wanted - this.force) * (1 - Math.exp(-3.2 * dt))
    this.wind.x = this.way.x * this.force * strength
    this.wind.z = this.way.z * this.force * strength
    for (const player of match.players) {
      if (player.y <= 0.3 || player.action === 'dunk' || player.action === 'grab') continue
      player.x += this.way.x * this.force * 0.8 * dt
      player.z += this.way.z * this.force * 0.8 * dt
    }

    // Each sheet runs from one side to the other and back, resting a little at the ends.
    this.clock += dt
    for (const sheet of this.sheets) {
      const swing = Math.sin(this.clock * 0.46 + sheet.phase)
      sheet.z = Math.sign(swing) * Math.abs(swing) ** 0.75 * (halfWidth - sheetSize.half - 0.2)
    }
    this.catch(match)
  }

  private turn(match: Match) {
    if (this.state === 'calm') {
      // Mostly along the court, now and then across it.
      const angle = this.random.between(-0.5, 0.5) + (this.random.next() < 0.5 ? 0 : Math.PI)
      this.way.x = Math.cos(angle)
      this.way.z = Math.sin(angle)
      this.state = 'stirring'
      this.left = warning
      match.cue('stir', { x: 0, y: 0, z: 0 })
    } else if (this.state === 'stirring') {
      this.state = 'gusting'
      this.left = this.random.between(4.5, 6.5)
      match.cue('gust', { x: this.way.x, y: 0, z: this.way.z })
    } else {
      this.state = 'calm'
      this.left = this.random.between(7, 12)
    }
  }

  // A ball that runs into a sheet loses its pace and drops.
  private catch(match: Match) {
    const { ball } = match
    const from = this.before
    this.before = { x: ball.x, z: ball.z }
    if (match.holder || ball.leg || Math.abs(ball.x - from.x) > 1) return

    for (const sheet of this.sheets) {
      const crossed = (from.x - sheet.x) * (ball.x - sheet.x) <= 0 && from.x !== ball.x
      const inside = Math.abs(ball.z - sheet.z) < sheetSize.half + ballRadius && ball.y > sheetSize.bottom - ballRadius && ball.y < sheetSize.top
      if (!crossed || !inside || Math.abs(ball.vx) < 1.5) continue

      ball.x = sheet.x - Math.sign(ball.vx) * 0.12
      match.cue('flap', ball, Math.abs(ball.vx))
      ball.vx *= -0.16
      ball.vz *= 0.3
      ball.vy *= 0.5
      ball.touched = true
      if (ball.flight === 'pass') ball.release('loose')
      this.before = { x: ball.x, z: ball.z }
      return
    }
  }

  // Whether a sheet hangs in the line of a pass.
  override screened(from: Spot, to: Spot) {
    return this.sheets.some(sheet => {
      if ((from.x - sheet.x) * (to.x - sheet.x) >= 0) return false
      const z = from.z + (to.z - from.z) * (sheet.x - from.x) / (to.x - from.x)
      return Math.abs(z - sheet.z) < sheetSize.half + 0.35
    })
  }
}
