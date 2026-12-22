import type { EightPosition } from './eight-ai.ts'
import type { Difficulty, Match } from '../gameplay/match.ts'
import type { NinePosition } from './nine-ai.ts'
import type { ComputerAction, ComputerShot } from './shot-planner.ts'
import type { SnookerPosition } from './snooker-ai.ts'
import { ease } from '../simulation/stroke.ts'

export type ComputerRequest = { difficulty: Difficulty } & (
  | { discipline: 'eight'; position: EightPosition }
  | { discipline: 'nine'; position: NinePosition }
  | { discipline: 'snooker'; position: SnookerPosition }
)

function requestFor(match: Match): ComputerRequest {
  const { balls, breaking, hand, spinStrength, discipline, group, result, pushOut, tableOffered } = match
  const position = { balls, breaking, hand, spinStrength }
  const { difficulty } = match.options.computer!
  if (discipline === 'eight') return { discipline, difficulty, position: { ...position, group, result } }
  if (discipline === 'nine') return { discipline, difficulty, position: { ...position, pushOut, tableOffered } }
  if (!match.frame) throw new Error('Missing snooker frame')
  const { points, on, freeBall, decision, replay, misses } = match.frame
  const frame = { points, on, freeBall, decision, replay, misses }
  return { discipline, difficulty, position: { ...position, turn: match.turn, frame } }
}

// Set the declaration before the wind-up, so the HUD and referee see
// the same call even on a bank, a safety or an inaccurate stroke.
export function prepareShot(match: Match, plan: ComputerShot) {
  if (plan.place && !match.place(0, plan.place)) return false
  if (match.discipline === 'eight' && !match.breaking) {
    const { call } = plan
    if (!call) return false
    const safe = call === 'safety'
    if (safe !== match.safety) match.toggleSafety()
    if (!safe) match.call = call
  }
  if (match.frame?.canNominate) {
    if (match.frame.on === 'colour' && !plan.colour) return false
    if (!match.nominateColour(plan.colour ?? null)) return false
  }
  return match.canStrike
}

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

  get choice() {
    return this.action && this.action.type !== 'shot' ? this.action.type : null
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
    const request = requestFor(match)

    // One worker owns one decision. A queued response from a paused,
    // timed-out or replaced rack must never affect a later turn.
    let worker: Worker
    try {
      worker = new Worker(new URL('./ai-worker.ts', import.meta.url), { type: 'module' })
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
      if (data.type === 'shot' && !prepareShot(match, data)) {
        fail('Invalid computer placement or shot declaration')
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
      // Give the player time to read a foul ruling before moving the balls.
      if (match.discipline !== 'nine' && this.elapsed < 1.5) return null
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
