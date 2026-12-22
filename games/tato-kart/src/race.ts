import { asphalt, barrier, beside, frameAt, lapLength, locate, pads, padWidth, wrapAngle } from './course.ts'
import { Drift } from './drift.ts'

export const laps = 3
const halfWidth = 1.32
const halfLength = 1.8
export const wall = barrier - halfWidth
const step = 1 / 120
const interval = 3
const topSpeed = 180 / 3.6
const boostSpeed = 245 / 3.6
const driftSpeed = 55 / 3.6

export interface Input {
  gas: boolean
  brake: boolean
  steer: number
  drift: boolean
  nitro: boolean
}

// A spatial sample every three metres keeps a replay bounded even if the driver stops.
export type Sample = [milliseconds: number, centimetres: number, milliradians: number]
export const replayLength = laps * lapLength / interval + 1

export function replayAt(trace: Sample[], ms: number) {
  let low = 0
  let high = trace.length - 1

  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (trace[mid]![0] <= ms) low = mid
    else high = mid
  }

  const a = trace[low]!
  const b = trace[high]!
  const t = Math.min(1, Math.max(0, (ms - a[0]) / (b[0] - a[0])))

  return {
    distance: (low + t) * interval,
    offset: (a[1] + (b[1] - a[1]) * t) / 100,
    yaw: a[2] / 1000 + wrapAngle((b[2] - a[2]) / 1000) * t,
  }
}

export class Race {
  time = -3
  distance = 0
  offset = 0
  speed = 0

  // Travel, chassis and camera angles are clockwise from world north, in radians.
  heading = 0
  facing = 0
  cameraAngle = 0
  steer = 0
  readonly drift = new Drift()
  slide = 0
  charge = 0
  boost = 0
  boostEffect = 0
  impact = 0

  readonly splits: number[] = []
  readonly trace: Sample[] = [[0, 0, 0]]
  private pending = 0
  private touching = false

  get ms() {
    return Math.max(0, Math.round(this.time * 1000))
  }

  get finished() {
    return this.splits.length === laps
  }

  get lapDistance() {
    return (this.distance % lapLength + lapLength) % lapLength
  }

  // Only the renderer and the compact ghost poses use road-relative yaw.
  get yaw() {
    return wrapAngle(this.facing - frameAt(this.distance).angle)
  }

  get lapTimes() {
    return this.splits.map((split, i) => split - (this.splits[i - 1] ?? 0))
  }

  gap(trace: Sample[]) {
    // Compare actual crossing times at the last shared marker. Interpolating
    // across acceleration or a stop would show a gap even on identical runs.
    const index = this.trace.length - 1
    return this.trace[index]![0] - trace[index]![0]
  }

  advance(seconds: number, input: Input) {
    this.pending += seconds

    while (this.pending >= step - 1e-10 && !this.finished) {
      this.pending -= step

      if (this.time < 0) {
        this.time += step
        if (this.time > -1e-9) this.time = 0
      } else {
        this.drive(input)
      }
    }
  }

  private drive(input: Input) {
    this.boost = Math.max(0, this.boost - step)
    this.impact = Math.max(0, this.impact - step)

    const change = input.steer - this.steer
    const rate = change * this.steer < 0 ? 18 : 10
    this.steer += Math.sign(change) * Math.min(Math.abs(change), rate * step)

    const rough = Math.abs(this.offset) > asphalt
    const eligible = this.speed >= driftSpeed && !rough && !input.brake && !this.impact
    this.drift.update(step, input, eligible, this.facing - this.heading)

    if (input.nitro && this.charge === 1 && !this.boost && !input.brake) {
      this.charge = 0
      this.boost = 1.8
    }

    const boosted = this.boost > 0
    const limit = rough ? 21 : boosted ? boostSpeed : topSpeed - Math.abs(this.steer) * 3
    const thrust = boosted ? 35 : 19 - this.speed * 0.27

    if (input.brake) this.speed = Math.max(0, this.speed - 31 * step)
    else if (this.speed > limit) this.speed = Math.max(limit, this.speed - (rough ? 23 : 11) * step)
    else if (input.gas || boosted) this.speed = Math.min(limit, this.speed + thrust * step)
    else this.speed = Math.max(0, this.speed - 8 * step)

    this.turn(input, rough)

    const from = this.distance
    const road = frameAt(from)
    const { x, z } = beside(road, this.offset)
    const pitch = road.pitch * Math.cos(this.heading - road.angle)
    const move = this.speed * step * Math.cos(pitch)
    const next = locate(x + Math.sin(this.heading) * move, z - Math.cos(this.heading) * move, from)
    const travel = next.distance - from
    const position = this.lapDistance
    this.distance = next.distance
    this.offset = next.offset
    this.checkRail(next.frame.angle)
    this.applySlip(input)

    for (const pad of pads) {
      if (position < pad.at && position + travel >= pad.at && Math.abs(this.offset - pad.offset) <= padWidth / 2) {
        this.boost = Math.max(this.boost, 0.76)
      }
    }

    // A momentary bounce must not whip the camera around on a head-on impact.
    const follow = this.impact ? this.facing : this.heading
    this.cameraAngle += (follow - this.cameraAngle) * step * 14
    this.boostEffect += (Math.min(1, this.boost * 3) - this.boostEffect) * step * 12

    this.time += step
    this.recordProgress(from)
  }

  private turn(input: Input, rough: boolean) {
    const { phase, side, age } = this.drift
    if (phase === 'counter' || phase === 'cut') {
      // Countersteering unwinds the nose toward the velocity. A cut leaves
      // almost all the momentum on the original line.
      const cut = phase === 'cut'
      const unwind = (this.facing - this.heading) * step / (cut ? 0.024 : 0.058)
      const correction = unwind * (cut ? 0.92 : 0.65)
      this.facing -= correction
      this.heading += unwind - correction
      this.steer = 0
      return
    }

    // Let the driven wheels pull the nose away even when pinned against a rail.
    const turningSpeed = rough && input.gas && !input.brake ? Math.max(12, this.speed) : this.speed
    const turnRate = Math.min(turningSpeed * 0.12, 1.84 - this.speed * 0.014)
    let turn = this.steer
    let gripTime = 0.045 + this.impact * 0.4

    if (phase === 'entry') {
      turn = turn * 1.5 + side * 0.55 * Math.max(0, 1 - age / 0.1)
      gripTime = 0.24
    } else if (phase === 'shortDrift') {
      gripTime = 0.07
    } else if (phase === 'fullDrift') {
      turn *= input.drift ? 1.6 : 1.24
      gripTime = input.steer ? 0.23 : 0.16
    }

    this.facing += turn * turnRate * step
    this.heading += (this.facing - this.heading) * step / gripTime
  }

  private applySlip(input: Input) {
    // A tick that started on the asphalt can still end on the shoulder.
    if (Math.abs(this.offset) > asphalt || this.speed < driftSpeed) this.drift.cancel()
    const angle = this.drift.measure(step, this.facing - this.heading)
    const { phase, side } = this.drift
    this.slide = side * Math.min(1, angle / 0.44)
    if (!this.slide || phase === 'counter' || phase === 'cut') return

    // Charge per metre of controlled slip, with a steeper speed cost at large angles.
    if (input.steer || phase === 'shortDrift') {
      const gain = Math.sqrt(Math.min(1, angle / 0.35)) * this.speed * step * 0.014
      this.charge = Math.min(1, this.charge + gain)
    }
    this.speed -= this.speed * this.slide ** 2 * 0.22 * step
  }

  private checkRail(angle: number) {
    // Project the rotated kart's footprint onto the rail normal, including the bumpers.
    const yaw = this.facing - angle
    const limit = barrier - halfWidth * Math.abs(Math.cos(yaw)) - halfLength * Math.abs(Math.sin(yaw))
    const scraping = this.touching
    this.touching = Math.abs(this.offset) > limit
    if (!this.touching) return

    const side = Math.sign(this.offset)
    this.offset = side * limit
    const normal = Math.sin(this.heading - angle)
    if (normal * side <= 0) return

    // A rail can deflect velocity, not steer the nose. Sustained contact
    // scrubs speed instead of repeatedly bouncing or driving along the wall.
    const tangent = Math.cos(this.heading - angle)
    if (scraping || this.impact || Math.abs(normal) * this.speed < 1) {
      this.speed *= Math.abs(tangent)
      return
    }

    const bounce = -0.38 * normal
    this.heading = this.facing + wrapAngle(angle + Math.atan2(bounce, tangent) - this.facing)
    this.speed *= Math.hypot(tangent, bounce) * (1 - 0.22 * Math.abs(normal))
    this.boost = 0
    this.impact = 0.42
  }

  private recordProgress(from: number) {
    // Only the first forward crossing of each marker counts, even after a U-turn.
    const next = this.trace.length * interval
    if (from >= next || this.distance < next) return

    const crossing = Math.round((this.time - step * (this.distance - next) / (this.distance - from)) * 1000)
    this.trace.push([crossing, Math.round(this.offset * 100), Math.round(this.yaw * 1000)])

    if (next % lapLength === 0) this.splits.push(crossing)
    if (this.finished) {
      this.distance = next
      this.time = crossing / 1000
    }
  }
}
