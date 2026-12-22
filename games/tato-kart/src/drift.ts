import type { Input } from './race.ts'

type Move = 'shortDrift' | 'fullDrift' | 'counter' | 'cut'

// Seconds from initial tyre breakaway, not from the release of Shift.
const cutDelay = 0.6
const cutWindow = 0.1

export class Drift {
  side = 0
  rate = 0
  gripTime = 0
  cue: Move | null = null
  private cueTime = 0
  private age = 0
  private peak = 0
  private driving = false
  private shift = false
  private steering = false
  private cutTime = 0
  private cutting = false

  private show(move: Move) {
    this.cue = move
    this.cueTime = 0.32
  }

  private finish() {
    this.side = this.rate = this.peak = this.age = this.cutTime = 0
    this.driving = this.cutting = false
  }

  cancel() {
    this.finish()
    this.cue = null
  }

  update(dt: number, input: Input, eligible: boolean, slip: number, steer: number, turnRate: number) {
    const pressed = input.drift && !this.shift
    const start = input.drift && input.steer !== 0 && (pressed || !this.steering)
    this.shift = input.drift
    this.steering = !!input.steer || !!input.both
    this.cueTime -= dt
    if (this.cueTime <= 0) this.cue = null

    if (!eligible) {
      this.cancel()
      return
    }

    const wheelRate = steer * turnRate
    if (!this.side) {
      if (!start) return
      this.side = Math.sign(input.steer)
      // Carry the turn already in progress into the slide. A simultaneous
      // tap from straight ahead starts with very little angular momentum.
      this.rate = wheelRate
    }

    const angle = this.side * slip
    // Only the loaded part of the turn sets the strength of the release.
    if (this.driving) this.peak = Math.max(this.peak, angle)
    const inward = input.steer * this.side > 0
    const overlap = !!input.both && input.drift
    const counter = input.steer * this.side < 0 || overlap
    const full = this.peak >= 0.12

    // Re-engaging the rear tyres takes time. Accept either key order for a
    // cut, but never turn the Shift held since entry into a second press.
    this.cutTime = pressed && this.age >= cutDelay - 1e-9 ? cutWindow : Math.max(0, this.cutTime - dt)
    if (counter && this.cutTime > 0) this.cutting = true
    this.driving = inward && input.drift && !this.cutting

    // After a flick, give the wheels control as soon as they can turn
    // faster than the remaining yaw. A held overlap can pull past neutral.
    const wheelsCaughtUp = !full && inward && (wheelRate - this.rate) * this.side >= 0
    const aligned = angle < (overlap ? -Math.min(this.peak, 0.45) : 0.015) && this.rate * this.side < 0.25
    if (!this.driving && (aligned || wheelsCaughtUp)) {
      if (wheelsCaughtUp) this.show('shortDrift')
      this.finish()
      return
    }
    this.age += dt

    if (this.driving) {
      const target = turnRate * (0.7 * this.side + 1.48 * steer)
      // The rear tyres resist further rotation as the kart approaches broadside.
      const resistance = 1 + Math.max(0, angle - 0.6) * 1.8
      this.rate += (target / resistance - this.rate) * dt / 0.085
      this.gripTime = 0.46
      if (full) this.show('fullDrift')
      return
    }

    // Let the nose keep rotating after lift-off. Slip supplies a restoring
    // torque, while countersteering changes the rate only for as long as held.
    const load = Math.min(1, Math.max(0, (this.peak - 0.055) / 0.155))
    const pull = this.cutting || overlap
    const force = pull ? -16 : counter ? -5.5 : inward && full ? 4.5 : 0
    const damping = pull ? 4 : 1 / (0.052 + 0.32 * load)
    this.rate += (force * this.side - 4 * slip - damping * this.rate) * dt
    this.gripTime = pull ? 0.48 : 0.052 + (counter ? 0.35 : 0.42) * load

    if (this.cutting) this.show('cut')
    else if (counter) this.show('counter')
    else if (this.cue !== 'counter') this.show(full ? 'fullDrift' : 'shortDrift')
  }
}
