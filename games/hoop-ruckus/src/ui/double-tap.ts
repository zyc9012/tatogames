// Longest gap between the two presses, in milliseconds.
const quick = 280

// Turns two quick presses of the same direction into a run.
export class DoubleTap {
  private last = { action: '', at: -Infinity }
  running = false

  press(action: string, at: number) {
    this.running ||= action === this.last.action && at - this.last.at <= quick
    this.last = { action, at }
  }

  // Call once no direction is held. Changing direction on the way keeps the run going.
  stop() {
    this.running = false
  }
}
