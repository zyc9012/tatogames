import type { Input } from './race.ts'

const jetWindow = 0.35
const duration = 0.55
const tolerance = 1e-9

export function launchWindow(time: number) {
  return time >= -0.08 - tolerance && time <= 0.15 + tolerance
}

// All deadlines are in race seconds. Negative times are on the starting grid.
export class Jets {
  window: 'single' | 'pair' | 'second' | null = null
  until = 0
  kind: 'launch' | 'mini' | 'double' | null = null
  queued = false
  private expires = 0
  private onGrid = false
  private throttle = false
  private lifted = -Infinity
  private earlyTap = -Infinity

  input(now: number, input: Input) {
    const pressed = input.gas && !this.throttle
    if (this.throttle && !input.gas) this.lifted = now
    this.throttle = input.gas

    if (now < 0 && !this.kind) this.onGrid = true
    if (!pressed || input.brake) return
    if (this.onGrid && launchWindow(now)) {
      this.onGrid = false
      this.kind = 'launch'
      this.until = Math.max(0, now) + 0.8
      return
    }

    // Only a recent lift counts. Touch has a separate button over auto-throttle.
    const exit = this.window ? this.expires - jetWindow : now
    if (!input.autoThrottle && this.lifted < exit - 0.15 - tolerance) return
    if (this.window && now <= this.expires + tolerance) this.fire(now)
    else this.earlyTap = now
  }

  offer(now: number, count: 1 | 2) {
    this.window = count === 2 ? 'pair' : 'single'
    this.expires = now + jetWindow
    // A re-press just before the tyres grip counts on the first clean exit tick.
    if (now - this.earlyTap <= 0.08 + tolerance) this.fire(now)
  }

  private fire(now: number) {
    this.earlyTap = -Infinity
    if (this.window === 'second') {
      // Two quick taps yield two consecutive pulses, not double thrust.
      this.queued = true
      this.window = null
      return
    }
    this.window = this.window === 'pair' ? 'second' : null
    this.expires = now + jetWindow
    this.kind = 'mini'
    this.until = now + duration
  }

  windowLeft(now: number) {
    return Math.max(0, Math.min(1, (this.expires - now) / jetWindow))
  }

  update(now: number, sliding: boolean) {
    if (sliding || now > this.expires + tolerance) this.window = null
    if (now < this.until - tolerance) return
    if (this.queued) {
      this.kind = 'double'
      this.until += duration
      this.queued = false
    } else {
      this.kind = null
      this.until = 0
    }
  }

  cancel() {
    this.window = null
    this.queued = false
    this.until = 0
    this.kind = null
    this.lifted = this.earlyTap = -Infinity
  }
}
