import { Game, type Rule } from '../gameplay/board.ts'
import type { Level } from '../gameplay/match.ts'
import { chooseMove } from './search.ts'

export interface Request {
  rule: Rule
  moves: readonly number[]
  level: Level
}

self.onmessage = ({ data }: MessageEvent<Request>) => {
  const game = new Game(data.rule, data.moves)
  self.postMessage(chooseMove(game, data.level))
}
