import { Geom, type Physics } from 'phaser'

import type { Ocean } from '../art/ocean.ts'
import { type Hazard, type Mission, WIDTH } from './rules.ts'
import { play } from '../sound.ts'

const WARNING_MS = 1800
const STRIKE_MS = 350

export class Conditions {
  current = 0
  scanning = false

  private mission: Mission
  private ship: Physics.Arcade.Image
  private channel = new Geom.Rectangle()
  private pingX = 0
  private strikeX: number | null = null
  private nextStrike: number
  private striking = false

  constructor(mission: Mission, ship: Physics.Arcade.Image) {
    this.mission = mission
    this.ship = ship
    this.nextStrike = mission.strike?.period ?? Infinity

    if (mission.ice) {
      const body = ship.body
      if (!body || !('setBoundsRectangle' in body)) throw new Error('Ice requires a moving hull')

      // Only the ship uses these moving bounds. Submarines can still pass under the ice.
      this.channel.setTo(0, 0, WIDTH, body.world.bounds.height)
      body.setBoundsRectangle(this.channel)
    }
  }

  update(now: number, ocean: Ocean): Hazard | null {
    const { ice, sonar, current, strike } = this.mission
    if (ice) this.driftIce(now, ocean, ice)
    if (sonar) this.scan(now, ocean)
    if (current) this.flow(now, ocean, current)
    if (!strike) return null

    const left = this.nextStrike - now
    if (left > WARNING_MS) return null

    // Sample the ship's position once so the strike lands exactly where the warning appeared.
    if (this.strikeX === null) {
      this.strikeX = Math.round(this.ship.x)
      play('alarm')
    }

    if (left < -STRIKE_MS) {
      this.strikeX = null
      this.striking = false
      this.nextStrike += strike.period
      return null
    }

    if (left <= 0 && !this.striking) {
      this.striking = true
      play('boom')
    }

    const radius = strike.kind === 'eruption' ? 28 : 20
    this.drawStrike(ocean, this.strikeX, strike.kind, radius, left)

    const hull = this.ship.body!

    if (this.striking && hull.x < this.strikeX + radius && hull.right > this.strikeX - radius) {
      return strike.kind
    }

    return null
  }

  private driftIce(now: number, { g, surface, height }: Ocean, width: number) {
    const left = Math.round(width + 24 * Math.sin(now / 1850))
    const right = Math.round(width + 24 * Math.cos(now / 2250))

    this.channel.setTo(left, 0, WIDTH - left - right, height)

    for (const side of [1, -1]) {
      const edge = side === 1 ? left : WIDTH - right
      const y = surface + Math.round(Math.sin(now / 640 + side))
      const length = side === 1 ? left : right

      for (let i = 0; i < length; i += 4) {
        const x = edge - side * i - (side === 1 ? 4 : 0)
        const above = Math.round(4 + Math.min(i, 52) / 5 + 4 * Math.sin(i / 13))
        const below = Math.round(4 + Math.min(i, 36) / 2 + 5 * Math.sin(i / 6))

        g.fillStyle(0x16487b).fillRect(x, y - above, 4, above + below + 2)
        g.fillStyle(0x43b9d4).fillRect(x, y, 4, below)
        g.fillStyle(i % 16 ? 0xacdeff : 0x76bedc).fillRect(x, y - above, 4, above + 3)
        g.fillStyle(0xf5ffff).fillRect(x, y - above, 4, 4)
      }
    }
  }

  private scan(now: number, { g, height, surface }: Ocean) {
    const phase = now % 4200

    if (phase < 1550 && !this.scanning) {
      this.pingX = this.ship.x
      play('ping')
    }

    this.scanning = phase < 1550
    if (!this.scanning) return

    const radius = Math.hypot(WIDTH, height - surface) * phase / 1550

    for (const offset of [0, 18, 48]) {
      if (radius > offset) {
        g.lineStyle(2, 0x64ffe1, 0.5 - offset / 140)
          .strokeCircle(this.pingX, surface, radius - offset)
      }
    }
  }

  private flow(now: number, { g, surface, height }: Ocean, strength: number) {
    this.current = strength * Math.cos(now / 1750)

    const dir = Math.sign(this.current)

    // Integrate velocity in seconds so the arrows drift at the same speed as the bombs.
    const dx = strength * 1.75 * Math.sin(now / 1750)

    g.lineStyle(2, 0xb2fff5, Math.abs(this.current) / strength * 0.68)

    for (const depth of [0.12, 0.58]) {
      const y = Math.round(surface + depth * (height - surface))

      for (let i = -1; i < 8; i++) {
        const x = Math.round(i * 112 + dx)

        for (const offset of [0, 6]) {
          g.lineBetween(x + offset, y - 4, x + offset + dir * 5, y)
            .lineBetween(x + offset, y + 4, x + offset + dir * 5, y)
        }
      }
    }
  }

  private drawStrike({ g, surface, height }: Ocean, x: number, kind: Hazard, radius: number, left: number) {
    const lava = kind === 'eruption'
    const color = lava ? 0xff5a28 : 0xffe25b
    const top = lava ? surface - 24 : 0
    const bottom = lava ? height : surface + 36
    const w = 2 * radius

    g.fillStyle(color, this.striking ? 0.78 : 0.22).fillRect(x - radius, top, w, bottom - top)

    for (const side of [-1, 1]) {
      const edge = x + side * radius
      g.lineStyle(2, color).lineBetween(edge, top, edge, bottom)
    }

    if (!this.striking) {
      const y = surface + 17
      g.fillStyle(0x381735).fillRect(x - radius, y - 3, w, 8)
      g.fillStyle(color).fillRect(x - radius + 2, y - 1, Math.ceil((w - 4) * left / WARNING_MS), 4)

      for (let j = 0; j < 2; j++) {
        const cy = surface + (lava ? 34 + j * 11 : -39 - j * 11)
        g.lineStyle(3, color).lineBetween(x - 6, cy, x, cy + (lava ? -6 : 6))
          .lineBetween(x + 6, cy, x, cy + (lava ? -6 : 6))
      }

      return
    }

    let px = x

    for (let y = top; y < bottom; y += 12) {
      const next = x + Math.round(Math.sin((y + left) / 5) * 13)
      g.lineStyle(lava ? 18 : 5, lava ? 0xffca37 : 0xfaffff).lineBetween(px, y, next, y + 12)
      px = next
    }
  }
}
