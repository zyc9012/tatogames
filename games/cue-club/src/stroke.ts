import { maxSpeed, maxSpin } from './physics.ts'
import { clamp } from './table.ts'

export function aim() {
  return { angle: 0, tilt: 0.258, distance: 1.15, side: 0, top: 0 }
}

export type Aim = ReturnType<typeof aim>

export function limitSpin(side: number, top: number, minTop: number) {
  const scale = Math.max(1, Math.hypot(side, top) / maxSpin)

  // Below the cushion cutoff, slide along the chord without losing side spin.
  if (top / scale < minTop) {
    const width = Math.sqrt(maxSpin ** 2 - minTop ** 2)
    return { side: clamp(side, width), top: minTop }
  }

  return { side: side / scale, top: top / scale }
}

export function adjustSpin(cue: Aim, dx: number, dy: number, minTop = -maxSpin) {
  const start = limitSpin(cue.side, cue.top, minTop)
  const tip = limitSpin(start.side + dx * 0.005, start.top - dy * 0.005, minTop)
  cue.side = tip.side
  cue.top = tip.top
}

export class Stroke {
  pull = 0
  private armed = false
  private velocity = 0
  private last = 0

  // Positive mouse Y draws the cue back. Distance only arms the stroke;
  // the speed of the final forward motion determines the impulse.
  move(dy: number, now: number, sensitivity: number) {
    if (!dy) return

    const dt = Math.max(1, now - this.last)
    this.last = now

    if (dy > 0) {
      this.pull = Math.min(260, this.pull + dy)
      if (this.pull >= 7) this.armed = true
      this.velocity = 0
      return
    }

    this.pull = Math.max(0, this.pull + dy)
    const speed = -dy / Math.min(dt, 45)
    const blend = this.velocity ? 1 - Math.exp(-dt / 17) : 1
    this.velocity += (speed - this.velocity) * blend

    if (this.pull || !this.armed) return

    this.armed = false
    return Math.min(maxSpeed, this.velocity * 3.6 * sensitivity)
  }
}
