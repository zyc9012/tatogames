import { asphalt, barrier, frameAt, lapLength, pads, padWidth } from './course.ts'

export const laps = 3
export const wall = barrier - 1.2
const step = 1 / 120
const interval = 3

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
    yaw: (a[2] + (b[2] - a[2]) * t) / 1000,
  }
}

export class Race {
  time = -3
  distance = 0
  offset = 0
  speed = 0
  heading = 0
  facing = 0
  steer = 0
  slide = 0
  charge = 0
  boost = 0
  boostEffect = 0
  impact = 0

  readonly splits: number[] = []
  readonly trace: Sample[] = [[0, 0, 0]]
  private pending = 0

  get ms() {
    return Math.max(0, Math.round(this.time * 1000))
  }

  get finished() {
    return this.splits.length === laps
  }

  get yaw() {
    return this.facing + this.steer * 0.055 + this.slide * 0.42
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
    this.steer += (input.steer - this.steer) * step * (input.steer ? 9 : 14)

    const rough = Math.abs(this.offset) > asphalt
    const drifting = input.drift && input.steer && this.speed > 13 && !rough && !input.brake
    this.slide += ((drifting ? this.steer : 0) - this.slide) * step * 8

    if (input.nitro && this.charge === 1 && !this.boost && !input.brake) {
      this.charge = 0
      this.boost = 1.8
    }

    const boosted = this.boost > 0
    const limit = rough ? 21 : boosted ? 56 : 40 - Math.abs(this.steer) * 3
    const thrust = boosted ? 35 : 19 - this.speed * 0.27

    if (input.brake) this.speed = Math.max(0, this.speed - 31 * step)
    else if (this.speed > limit) this.speed = Math.max(limit, this.speed - (rough ? 23 : 11) * step)
    else if (input.gas || boosted) this.speed = Math.min(limit, this.speed + thrust * step)
    else this.speed = Math.max(0, this.speed - 8 * step)

    // Heading is relative to the road, not the world. The inner line covers
    // more centreline metres per wheel rotation than the outside of a bend.
    const { bend } = frameAt(this.distance)
    const forward = this.speed * Math.cos(this.heading) / (1 - bend * this.offset)
    const steering = (this.steer * 0.88 + this.slide * 0.65) * Math.min(1, this.speed / 18)
    const grip = 2.3 - Math.abs(this.slide) * 0.55
    this.heading += (steering - forward * bend * 0.9 - this.heading * grip) * step
    this.heading = Math.max(-0.85, Math.min(0.85, this.heading))
    this.offset += this.speed * Math.sin(this.heading) * step

    if (drifting) {
      const gain = bend * this.slide > 0.004 ? 0.55 : 0.18
      this.charge = Math.min(1, this.charge + gain * Math.abs(this.slide) * step)
    }

    if (Math.abs(this.offset) > wall) {
      const side = Math.sign(this.offset)
      this.offset = side * wall
      this.heading = -side * 0.22

      if (!this.impact) {
        this.speed *= 0.57
        this.boost = 0
        this.impact = 0.42
      }
    }

    const position = this.distance % lapLength
    const travel = forward * step

    for (const pad of pads) {
      if (position < pad.at && position + travel >= pad.at && Math.abs(this.offset - pad.offset) <= padWidth / 2) {
        this.boost = Math.max(this.boost, 0.76)
      }
    }

    // Impacts deflect travel immediately, but the chassis and chase camera settle gradually.
    this.facing += (this.heading - this.facing) * step * 11
    this.boostEffect += (Math.min(1, this.boost * 3) - this.boostEffect) * step * 12

    this.time += step
    this.distance += travel

    // Interpolate the crossing, rather than rounding each split to a physics tick.
    const next = this.trace.length * interval
    if (this.distance < next) return

    const crossing = Math.round((this.time - (this.distance - next) / forward) * 1000)
    this.trace.push([crossing, Math.round(this.offset * 100), Math.round(this.yaw * 1000)])

    if (next % lapLength === 0) this.splits.push(crossing)
    if (this.finished) {
      this.distance = next
      this.time = crossing / 1000
    }
  }
}
