import { maxSpeed, maxSpin, minimumTop } from './physics.ts'
import { clamp, poolTable, type Point } from './table.ts'

export function aim() {
  return { angle: 0, tilt: 0.258, distance: 1.15, side: 0, top: 0 }
}

export type Aim = ReturnType<typeof aim>

export function circleTop(side: number) {
  return Math.sqrt(maxSpin ** 2 - side ** 2)
}

export function limitSpin(cue: Point, angle: number, side: number, top: number, table = poolTable) {
  const scale = Math.max(1, Math.hypot(side, top) / maxSpin)
  const floor = minimumTop(cue, angle, side / scale, table)
  if (top / scale >= floor) return { side: side / scale, top: top / scale, minTop: floor }

  // Keep the requested side when lifting the tip. If the whole column is
  // blocked, find where the sloping rail limit meets the upper tip circle.
  let x = clamp(side, maxSpin)
  if (minimumTop(cue, angle, x, table) > circleTop(x)) {
    let inside = 0
    let outside = x
    while (Math.abs(outside - inside) > 1e-10) {
      const mid = (inside + outside) / 2
      if (minimumTop(cue, angle, mid, table) > circleTop(mid)) outside = mid
      else inside = mid
    }
    x = inside
  }

  const minTop = minimumTop(cue, angle, x, table)
  return { side: x, top: Math.max(minTop, clamp(top, circleTop(x))), minTop }
}

export function adjustSpin(aim: Aim, dx: number, dy: number, cue: Point, table = poolTable) {
  const start = limitSpin(cue, aim.angle, aim.side, aim.top, table)
  const tip = limitSpin(cue, aim.angle, start.side + dx * 0.005, start.top - dy * 0.005, table)
  aim.side = tip.side
  aim.top = tip.top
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
