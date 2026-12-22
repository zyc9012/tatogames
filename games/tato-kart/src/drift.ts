import type { Input } from './race.ts'

type Move = 'shortDrift' | 'fullDrift' | 'counter' | 'cut'
type Phase = 'grip' | 'entry' | Move

export class Drift {
  phase: Phase = 'grip'
  side = 0
  age = 0
  cue: Move | null = null
  private cueTime = 0
  private shift = false
  private steering = false
  private cutWindow = 0

  private change(phase: Phase) {
    this.phase = phase
    this.age = 0
    if (phase === 'grip') this.side = 0

    // A cut can finish in a few physics ticks. Keep the HUD cue readable.
    if (phase !== 'grip' && phase !== 'entry') {
      this.cue = phase
      this.cueTime = 0.32
    }
  }

  cancel() {
    this.change('grip')
    this.cue = null
    this.cutWindow = 0
  }

  update(dt: number, input: Input, eligible: boolean, slip: number) {
    const side = Math.sign(input.steer)
    const pressed = input.drift && !this.shift
    const start = input.drift && side !== 0 && (pressed || !this.steering)
    this.shift = input.drift
    this.steering = side !== 0

    if (!eligible) {
      this.cancel()
      return
    }

    this.cueTime -= dt
    if (this.cueTime <= 0 && this.phase !== 'fullDrift') this.cue = null

    // A cut needs a new press, not the Shift held since entry. Allow either
    // order when the player switches direction and re-presses almost together.
    this.cutWindow = pressed ? 0.07 : Math.max(0, this.cutWindow - dt)
    const opposite = side * this.side < 0
    if (this.phase !== 'grip' && this.phase !== 'cut' && opposite && this.cutWindow > 0) {
      this.cutWindow = 0
      this.change('cut')
      return
    }

    if (this.phase === 'counter' || this.phase === 'cut') {
      if (!start && Math.abs(slip) > 0.015) return
      this.change('grip')
    }

    if (start && (this.phase === 'grip' || this.phase === 'shortDrift')) {
      this.side = side
      this.cutWindow = 0
      this.change('entry')
      return
    }

    if (this.phase === 'grip') return
    if (opposite) {
      this.change('counter')
      return
    }

    const angle = this.side * slip
    if (this.phase === 'entry') {
      if (!input.drift || !side) this.change(angle > 0.015 ? 'shortDrift' : 'grip')
    } else if (this.phase === 'shortDrift') {
      if (this.age >= 0.14 || angle < 0.015) this.change('grip')
    } else if (angle < 0.06) this.change('grip')
  }

  // Classify the completed tick, not the next input: both 200 ms of
  // steering and actual rear slip are needed to sustain a full drift.
  measure(dt: number, slip: number) {
    if (this.phase === 'grip') return 0
    this.age += dt
    const angle = Math.max(0, this.side * slip)
    if (this.phase === 'entry' && this.age >= 0.2 - 1e-9 && angle >= 0.18) this.change('fullDrift')
    return angle
  }
}
