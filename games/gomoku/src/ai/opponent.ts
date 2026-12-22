import type { Move } from '../gameplay/board.ts'
import type { Match } from '../gameplay/match.ts'
import type { Request } from './worker.ts'

// Own one computation per turn. A delayed reply must not cross undo, a new
// game or the closing of the page, even if the next position looks identical.
export class Opponent {
  private worker: Worker | null = null
  private timer = 0

  stop() {
    this.worker?.terminate()
    this.worker = null
    clearTimeout(this.timer)
  }

  think(match: Match, play: (move: Move) => void, failed: (reason: unknown) => void) {
    if (this.worker) return
    if (typeof Worker === 'undefined') {
      failed('Web Workers are unavailable')
      return
    }

    const { game, settings } = match
    const { turn, moves, rule } = game
    const ply = moves.length
    const started = performance.now()
    let worker: Worker
    try {
      worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    } catch (error) {
      if (!(error instanceof DOMException || error instanceof TypeError)) throw error
      failed(error)
      return
    }

    this.worker = worker
    const fail = (reason: unknown) => {
      if (this.worker !== worker) return
      this.stop()
      failed(reason)
    }
    worker.onerror = event => fail(event.message)
    worker.onmessageerror = fail
    this.timer = window.setTimeout(() => fail('Move search timed out'), 8000)
    worker.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (this.worker !== worker) return
      if (typeof data !== 'number' || !Number.isInteger(data) || game.board[data] !== 0) {
        fail('Invalid computer move')
        return
      }

      clearTimeout(this.timer)
      this.timer = window.setTimeout(() => {
        if (this.worker !== worker) return
        this.stop()
        play({ at: data, stone: turn, ply })
      }, Math.max(0, 420 - (performance.now() - started)))
    }
    worker.postMessage({ rule, moves, level: settings.level } satisfies Request)
  }
}
