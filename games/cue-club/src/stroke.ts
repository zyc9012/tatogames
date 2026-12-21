import { maxElevation, maxSpeed, maxSpin, minimumTop, type Ball } from './physics.ts'
import { clamp, cueLine, poolTable, type Point, type Table } from './table.ts'

export function aim() {
  return { angle: 0, tilt: 0.258, distance: 1.15, side: 0, top: 0, elevation: 0 }
}

export type Aim = ReturnType<typeof aim>
export const restingTilt = 0.047

export function cueElevation(balls: Ball[], cue: Point, aim: Aim, table: Table) {
  const { radius, cueClearance } = table
  const { x, z, sin, cos, distance } = cueLine(cue, aim.angle, aim.side, table)
  const tipHeight = radius * (1 + aim.top)
  let clearance = Math.atan2(cueClearance - tipHeight, distance)

  for (const other of balls) {
    if (!other.id || other.pocket !== null) continue
    const dx = other.x - x
    const dz = other.z - z
    const behind = dz * cos - dx * sin
    const lateral = dx * cos + dz * sin
    const span = (radius + 0.009) ** 2 - lateral ** 2
    if (behind > 0 && span > 0) {
      clearance = Math.max(clearance, Math.atan2(radius + Math.sqrt(span) - tipHeight, behind))
    }
  }

  // The small resting rake of the cue is the neutral stroke.
  const minimum = clearance > restingTilt ? clearance : 0
  return Math.min(maxElevation, Math.max(minimum, aim.elevation))
}

export function ease(t: number) {
  const u = Math.min(1, Math.max(0, t))
  return u * u * (3 - 2 * u)
}

// Travel past contact, then withdraw along the shaft. At high elevations
// the bed, rather than the stroke speed, limits the follow-through.
export function followThrough(aim: Aim, speed: number, age: number, radius: number) {
  const duration = 0.13 - 0.006 * speed
  const retract = ease((age - duration - 0.025) / 0.22)
  if (retract === 1) return null

  const tilt = Math.max(restingTilt, aim.elevation)
  const depth = radius * Math.sqrt(1 - aim.top ** 2 - aim.side ** 2)
  const room = depth + (radius * (1 + aim.top * Math.cos(tilt)) - 0.006) / Math.sin(tilt)
  const reach = Math.min(room, 0.016 + 0.013 * speed)
  const forward = 1 - (1 - Math.min(1, age / duration)) ** 3
  return -0.008 - reach * forward * (1 - retract) + aim.distance * 0.82 * retract
}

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

// Trial shots and the live cue must clear the same cushions and intervening balls.
export function resolveAim(balls: Ball[], cue: Point, aim: Aim, table: Table) {
  const tip = { ...aim, ...limitSpin(cue, aim.angle, aim.side, aim.top, table) }
  return { ...tip, elevation: cueElevation(balls, cue, tip, table) }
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
