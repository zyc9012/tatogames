import type { Match } from './match.ts'
import type { ComputerAction, NineRequest } from './nine-ai.ts'
import { ease } from './stroke.ts'

export class Computer {
  private worker: Worker | null = null
  private timeout = 0
  private action: ComputerAction | null = null
  private from = 0
  private elapsed = 0
  pull = 0

  get thinking() {
    return !!this.worker || this.elapsed < 0.3
  }

  get animating() {
    return !!this.action
  }

  get pushing() {
    return this.action?.type === 'shot' && this.action.push
  }

  stopThinking() {
    this.worker?.terminate()
    this.worker = null
    clearTimeout(this.timeout)
  }

  reset() {
    this.stopThinking()
    this.action = null
    this.elapsed = this.pull = 0
  }

  think(match: Match, ready: () => void, failed: (reason: unknown) => void) {
    if (this.worker || this.action) return
    if (typeof Worker === 'undefined') {
      failed('Web Workers are unavailable')
      return
    }
    const { balls, breaking, hand, pushOut, tableOffered, spinStrength } = match
    const request: NineRequest = {
      position: { balls, breaking, hand, pushOut, tableOffered, spinStrength },
      difficulty: match.options.computer!.difficulty,
    }

    // One worker owns one decision. A queued response from a paused,
    // timed-out or replaced rack must never affect a later turn.
    let worker: Worker
    try {
      worker = new Worker(new URL('./nine-worker.ts', import.meta.url), { type: 'module' })
    } catch (error) {
      if (!(error instanceof DOMException || error instanceof TypeError)) throw error
      failed(error)
      return
    }

    this.worker = worker
    const fail = (reason: unknown) => {
      if (worker !== this.worker) return
      this.reset()
      failed(reason)
    }
    worker.onerror = event => fail(event.message)
    worker.onmessageerror = fail
    this.timeout = window.setTimeout(() => fail('Computer planning timed out'), 8000)
    worker.onmessage = ({ data }: MessageEvent<ComputerAction>) => {
      if (worker !== this.worker) return
      if (data.type === 'shot' && data.place && !match.place(0, data.place)) {
        fail('Invalid computer cue placement')
        return
      }
      this.stopThinking()
      this.action = data
      this.from = match.aim.angle
      ready()
    }
    worker.postMessage(request)
  }

  advance(match: Match, seconds: number, reduced: boolean) {
    const action = this.action
    if (!action) return null
    this.elapsed += seconds * (match.options.computer!.fast ? 3 : 1)
    if (this.thinking) return null
    if (action.type !== 'shot') {
      match.choose(action.type)
      this.reset()
      return null
    }

    // Interpolate on the short arc, then use the exact planned angle
    // at impact. Only the wind-up is accelerated, never the simulation.
    const t = reduced ? 1 : ease((this.elapsed - 0.3) / 0.68)
    const { angle, top, side, elevation } = action.aim
    const delta = angle - this.from
    match.aim.angle = t === 1 ? angle : this.from + Math.atan2(Math.sin(delta), Math.cos(delta)) * t
    match.aim.top = top * t
    match.aim.side = side * t
    match.aim.elevation = elevation * t
    if (!reduced) {
      const back = ease((this.elapsed - 0.98) / 0.36)
      const forward = ease((this.elapsed - 1.34) / 0.16)
      this.pull = (0.045 + 0.016 * action.speed) * (back - forward)
    }
    if (this.elapsed < (reduced ? 0.65 : 1.5)) return null

    if (action.push) match.togglePushOut()
    this.reset()
    return action.speed
  }
}
