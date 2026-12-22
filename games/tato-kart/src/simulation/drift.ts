import type { Input } from './race.ts'

type Move = 'shortDrift' | 'fullDrift' | 'counter' | 'cut'

const rollingGripTime = 0.045

export class Drift {
  side = 0
  rate = 0
  gripTime = rollingGripTime
  private lock = 0
  private load = 0
  cue: Move | null = null
  private cueTime = 0

  // These labels describe the result, never the forces acting on the kart.
  private describe(slip: number, direction: number) {
    if (direction * this.side < 0) {
      this.cue = this.rate * this.side < -1.25 ? 'cut' : 'counter'
    } else if (this.cue !== 'cut' && this.cue !== 'counter') {
      this.cue = Math.abs(slip) >= 0.12 || this.cue === 'fullDrift' ? 'fullDrift' : 'shortDrift'
    } else return

    this.cueTime = 0.32
  }

  private roll(rate: number) {
    this.side = this.load = 0
    this.rate = rate
    this.gripTime = rollingGripTime
  }

  cancel() {
    this.roll(0)
    this.lock = 0
    this.cue = null
  }

  update(dt: number, input: Input, eligible: boolean, slip: number, steer: number, speed: number) {
    const wheelRate = steer * Math.min(speed * 0.072, 1.104 - speed * 0.0084)
    if (!eligible) {
      this.cancel()
      this.rate = wheelRate
      return
    }

    this.cueTime -= dt
    if (this.cueTime <= 0) this.cue = null

    // Rear brake lock and lateral tire load are fractions. A loaded axle takes
    // longer to hook up, leaving less grip to break on a quick reapplication.
    const previous = this.lock
    const response = input.drift ? 0.021 : 0.01 + 0.22 * this.load
    this.lock += (Number(input.drift) - previous) * dt / response

    const driftRate = Math.min(speed * 0.12, 1.84 - speed * 0.014)
    if (!this.side) {
      if (!input.drift || !input.steer) {
        this.rate = wheelRate
        return
      }

      this.cue = null
      this.side = Math.sign(input.steer)
      this.rate = steer * driftRate
    }

    // Strain limits how much load the tire can retain after brake release.
    const strain = Math.max(0, Math.min(1, (Math.abs(slip) - 0.055) / 0.14))
    const retained = this.load - dt * 1.85 * (1 - strain)
    this.load = Math.min(strain, Math.max(retained, strain * previous))
    this.gripTime = rollingGripTime + 0.415 * Math.max(this.lock, this.load)

    const angle = this.side * slip
    const aligned = angle < 0.015 && this.rate * this.side < 0.25
    const rolling = this.gripTime < 0.06 && Math.abs(this.rate - wheelRate) < 0.22 && Math.abs(slip) < 0.045
    if ((!input.drift || !input.steer) && (aligned || rolling)) {
      this.roll(wheelRate)
      return
    }
    if (angle < -0.06) {
      this.side = -this.side
      this.cue = null
    }

    // Front tire authority falls near broadside. The same signed torque can
    // deepen a turn or unwind it; only newly lost rear grip adds an impulse.
    const front = 1 / (1 + Math.max(0, Math.abs(slip) - 0.6) * 1.8)
    if (input.drift) {
      const target = driftRate * front * (0.7 * input.steer + 1.48 * steer)
      const impulse = (this.lock - previous) * (0.025 + 0.38 * this.load)
      this.rate += (target - this.rate) * (dt / (0.087 + 0.034 * this.load) + impulse)
    } else {
      const damping = (wheelRate * (1 - this.load) - this.rate) / (0.054 + 0.32 * this.load)
      this.rate += (damping + 5.5 * input.steer * front * this.load - 4 * slip) * dt
    }

    this.describe(slip, input.steer)
  }
}
