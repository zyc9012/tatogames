import type { Input } from './race.ts'

const duration = 0.55
const capacity = 2.5
const tolerance = 1e-9

export function launchWindow(time: number) {
  return time >= -0.08 - tolerance && time <= 0.15 + tolerance
}

// All deadlines are in race seconds. Negative times are on the starting grid.
export class Jets {
  until = 0
  kind: 'launch' | 'mini' | null = null
  pressure = 0
  private compression = 0
  private gripped = true
  private onGrid = false
  private throttle = false
  private earlyTap = -Infinity

  get available() {
    return this.gripped && this.kind !== 'launch' ? Math.floor(this.pressure) : 0
  }

  input(now: number, input: Input) {
    const pressed = input.gas && !this.throttle
    this.throttle = input.gas

    if (now < 0 && !this.kind) this.onGrid = true
    if (!pressed || input.brake) return

    // The starting grid supplies one preloaded pulse. Auto-throttle never
    // creates a pedal edge, but the touch boost pedal does.
    if (this.onGrid && launchWindow(now)) {
      this.onGrid = false
      this.fire(Math.max(0, now), 'launch')
    } else if (this.available) this.fire(now, 'mini')
    else if (!this.gripped) this.earlyTap = now
  }

  private fire(now: number, kind: 'launch' | 'mini') {
    this.earlyTap = -Infinity
    if (kind === 'mini') this.pressure--
    this.kind = kind
    this.until = now + (kind === 'launch' ? 0.8 : duration)
  }

  update(now: number, dt: number, speed: number, slip: number, side: number) {
    if (this.kind && now >= this.until - tolerance) this.stop()

    // The pump has finite travel between 0.02 and 0.08 radians of slip.
    // Only new lateral loading does work. Releasing a key cannot reset it.
    const compression = Math.max(0, Math.min(1, (Math.abs(slip) - 0.02) / 0.06))
    const stroke = Math.max(0, compression - this.compression)
    this.compression = compression
    const gain = Math.sign(side * slip) * stroke * 1.7 * Math.min(1, speed / 24)

    // Unspent fuel, including fuel already metered into the engine, is bounded.
    const burning = this.kind === 'mini' ? (this.until - now) / duration : 0
    const leak = side ? 0.12 : 1.65
    this.pressure = Math.max(0, Math.min(capacity - burning, this.pressure + gain - leak * dt))
    this.gripped = !side && Math.abs(slip) < 0.06
    if (this.gripped) {
      if (this.available && now - this.earlyTap <= 0.08 + tolerance) this.fire(now, 'mini')
      this.earlyTap = -Infinity
    }
  }

  stop() {
    this.until = 0
    this.kind = null
    this.earlyTap = -Infinity
  }

  // A hit loses stored tire pressure, not the pulse already in the engine.
  vent() {
    this.pressure = this.compression = 0
    this.gripped = true
    this.earlyTap = -Infinity
  }
}
