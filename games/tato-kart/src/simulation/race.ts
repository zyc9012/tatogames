import { beside, padWidth, wrapAngle } from '../maps/course.ts'
import { coralBay, type Course } from '../maps/index.ts'
import { Drift } from './drift.ts'
import { Jets } from './jets.ts'

export const laps = 3
const halfWidth = 1.32
const halfLength = 1.8
export const step = 1 / 120
const interval = 3
const topSpeed = 180 / 3.6
const boostSpeed = 245 / 3.6
const driftSpeed = 55 / 3.6

export interface Input {
  gas: boolean
  autoThrottle?: boolean
  brake: boolean
  steer: number
  drift: boolean
  nitro: boolean
}

// A spatial sample every three metres keeps a replay bounded even if the driver stops.
export type Sample = [milliseconds: number, centimetres: number, milliradians: number]

export function replayLength(course: Course) {
  return laps * course.lapLength / interval + 1
}

export function maxOffset(course: Course) {
  return course.barrier - halfWidth
}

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
  readonly course: Course
  time = -3
  distance = 0
  offset = 0
  speed = 0

  // Travel, chassis and camera angles are clockwise from world north, in radians.
  heading: number
  facing: number
  cameraAngle: number
  steer = 0
  turnEffect = 0
  headLift = 0
  readonly drift = new Drift()
  slide = 0
  driftEffect = 0
  onSkid?: (race: Race) => void
  readonly jets = new Jets()
  // Whole units are stored tanks, the fractional part fills the next tank.
  charge = 0
  nitro = 0
  private pad = 0
  private space = false
  boostEffect = 0
  impact = 0

  readonly splits: number[] = []
  readonly trace: Sample[] = [[0, 0, 0]]
  private pending = 0
  private touching = false
  private pinned = false

  constructor(course: Course = coralBay) {
    this.course = course
    this.heading = this.facing = this.cameraAngle = course.frameAt(0).angle
  }

  get ms() {
    return Math.max(0, Math.round(this.time * 1000))
  }

  get finished() {
    return this.splits.length === laps
  }

  get tanks() {
    return Math.floor(this.charge)
  }

  get boost() {
    if (this.time < 0) return 0
    return Math.max(this.nitro, this.pad, this.jets.until - this.time, 0)
  }

  get lapDistance() {
    const { lapLength } = this.course
    return (this.distance % lapLength + lapLength) % lapLength
  }

  // Only the renderer and the compact ghost poses use road-relative yaw.
  get yaw() {
    return wrapAngle(this.facing - this.course.frameAt(this.distance).angle)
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
    if (this.finished) return

    // Check button edges at the event timestamp, even for taps shorter than a tick.
    const now = this.time + this.pending
    const throttle = input.gas || !!input.autoThrottle
    if (!throttle) {
      // The track powers pads independently of the driver's pedal.
      this.nitro = 0
      this.jets.stop()
    }

    this.jets.input(now, input)
    if (throttle && input.nitro && !this.space && this.tanks && !this.nitro && !input.brake && !this.impact && now >= 0) {
      this.charge--
      this.nitro = 2.4
    }
    this.space = input.nitro
    this.pending += seconds

    while (this.pending >= step - 1e-10 && !this.finished) {
      this.pending -= step

      if (this.time < 0) {
        this.time += step
        if (this.time > -1e-9) this.time = 0
      } else {
        this.drive(input, throttle)
      }
    }
  }

  private drive(input: Input, throttle: boolean) {
    this.pad = Math.max(0, this.pad - step)
    this.impact = Math.max(0, this.impact - step)

    const change = input.steer - this.steer
    const rate = change * this.steer < 0 ? 18 : 10
    this.steer += Math.sign(change) * Math.min(Math.abs(change), rate * step)

    if (input.brake || this.impact) this.jets.vent()

    // Pads, nitro and jets run independently, but only the strongest thrust applies.
    const boosted = this.nitro > 0 || this.pad > 0
    const jet = this.jets.kind
    const limit = boosted ? boostSpeed : jet ? 215 / 3.6 : topSpeed - Math.abs(this.steer) * 3
    const thrust = boosted ? 35 : jet === 'launch' ? 34 : jet ? 28 : 19 - this.speed * 0.27

    if (input.brake) this.speed = Math.max(0, this.speed - 31 * step)
    else if (this.speed > limit) this.speed = Math.max(limit, this.speed - 11 * step)
    else if (throttle || this.pad) this.speed = Math.min(limit, this.speed + thrust * step)
    else this.speed = Math.max(0, this.speed - 8 * step)

    this.turn(input)

    const from = this.distance
    const road = this.course.frameAt(from)
    const { x, z } = beside(road, this.offset)
    const pitch = road.pitch * Math.cos(this.heading - road.angle)
    const move = this.speed * step * Math.cos(pitch)
    const next = this.course.locate(x + Math.sin(this.heading) * move, z - Math.cos(this.heading) * move, from)
    const travel = next.distance - from
    const position = this.lapDistance
    this.distance = next.distance
    this.offset = next.offset
    this.checkRail(next.frame.angle)
    this.applySlip()

    this.nitro = this.nitro <= step + 1e-9 ? 0 : this.nitro - step
    for (const pad of this.course.pads) {
      if (position < pad.at && position + travel >= pad.at && Math.abs(this.offset - pad.offset) <= padWidth / 2) {
        this.pad = 0.76
      }
    }

    // A momentary bounce must not whip the camera around on a head-on impact.
    const follow = this.impact ? this.facing : this.heading
    this.cameraAngle += (follow - this.cameraAngle) * step * 14
    this.driftEffect += (this.slide - this.driftEffect) * step * 7
    this.boostEffect += (Math.min(1, this.boost * 3) - this.boostEffect) * step * 12

    // The camera fades early, but the driver stays braced until thrust ends.
    const boosting = this.boost > 0
    this.headLift = Math.max(0, Math.min(1, this.headLift + (boosting ? step : -step) / 0.15))
    const turning = boosting ? 0 : this.steer * Math.min(1, this.speed / 12)
    this.turnEffect += (turning - this.turnEffect) * step * 18

    this.time += step
    if (this.slide) this.onSkid?.(this)
    this.jets.update(this.time, step, this.speed, this.facing - this.heading, this.drift.side)
    this.recordProgress(from)
  }

  private turn(input: Input) {
    // Rotating the kart can break contact for a tick. Keep steering authority
    // until the driven wheels have pulled clear at normal rolling speed.
    this.pinned = (this.pinned || this.touching) && this.speed < 12
    const pullingAway = this.pinned && (input.gas || input.autoThrottle) && !input.brake
    const turningSpeed = pullingAway ? 12 : this.speed
    const eligible = this.speed >= driftSpeed && !this.touching && !input.brake && !this.impact
    const slip = this.facing - this.heading
    this.drift.update(step, input, eligible, slip, this.steer, turningSpeed)

    this.facing += this.drift.rate * step
    this.heading += (this.facing - this.heading) * step / (this.drift.gripTime + this.impact * 0.4)
  }

  private applySlip() {
    if (this.touching) {
      this.drift.cancel()
      this.jets.vent()
    }

    const slip = this.drift.side ? this.facing - this.heading : 0
    const angle = Math.abs(slip)
    this.slide = Math.sign(slip) * Math.min(1, angle / 0.8)
    if (!this.slide) return

    this.speed -= this.speed * Math.abs(this.slide) ** 1.25 * 0.83 * step
    if (this.speed < driftSpeed) {
      this.drift.cancel()
      this.slide = 0
      return
    }

    // Slip work starts quadratically and saturates, while drag keeps growing.
    // A controlled slide earns more nitro per unit of speed lost than either extreme.
    const work = angle * angle
    const gain = work / (work + 0.048 ** 2) * this.speed * step * 0.017
    this.charge = Math.min(2, this.charge + gain)
  }

  private checkRail(angle: number) {
    // Project the rotated kart's footprint onto the rail normal, including the bumpers.
    const yaw = this.facing - angle
    const limit = this.course.barrier - halfWidth * Math.abs(Math.cos(yaw)) - halfLength * Math.abs(Math.sin(yaw))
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
    this.impact = 0.42
  }

  private recordProgress(from: number) {
    // Only the first forward crossing of each marker counts, even after a U-turn.
    const next = this.trace.length * interval
    if (from >= next || this.distance < next) return

    const crossing = Math.round((this.time - step * (this.distance - next) / (this.distance - from)) * 1000)
    this.trace.push([crossing, Math.round(this.offset * 100), Math.round(this.yaw * 1000)])

    if (next % this.course.lapLength === 0) this.splits.push(crossing)
    if (this.finished) {
      this.distance = next
      this.time = crossing / 1000
    }
  }
}
