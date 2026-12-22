import { Game, type Rule, type Stone } from './board.ts'

export type Level = 'easy' | 'normal' | 'hard'

export interface Settings {
  mode: 'computer' | 'local'
  rule: Rule
  level: Level
  human: Stone
}

export class Match {
  readonly settings: Settings
  game: Game

  constructor(settings: Settings, moves: readonly number[] = []) {
    this.settings = settings
    this.game = new Game(settings.rule, moves)
  }

  get computerTurn() {
    return !this.game.result && this.settings.mode === 'computer' && this.game.turn !== this.settings.human
  }

  get canUndo() {
    const opening = this.settings.mode === 'computer' && this.settings.human === 2 ? 1 : 0
    return this.game.moves.length > opening
  }

  undo() {
    if (!this.canUndo) throw new Error('No player move to undo')

    // Rewind to the human decision, whether the reply has arrived or not.
    const replied = this.settings.mode === 'computer' && this.game.turn === this.settings.human
    this.game = new Game(this.settings.rule, this.game.moves.slice(0, replied ? -2 : -1))
  }
}
