import { area, center, eligible, fives, other, size, type Board, type Cell, type Game, type Rule, type Stone } from '../gameplay/board.ts'
import type { Level } from '../gameplay/match.ts'

const three = 600
const four = 30000
const mate = 1_000_000
const weights = [0, 2, 24, three, four]
const middle = Math.floor(size / 2)

interface Candidate {
  at: number
  priority: number
}

// Score all empty intersections in a single pass over the possible fives.
// Each weight outweighs the weaker patterns through any one intersection.
function analyze(board: Board, turn: Stone, rule: Rule) {
  const attack = new Int32Array(area)
  const defense = new Int32Array(area)
  const threats = new Set<string>()
  let balance = 0

  for (const line of fives) {
    let black = 0
    let white = 0
    for (const at of line.points) {
      if (board[at] === 1) black++
      if (board[at] === 2) white++
    }
    if ((!black && !white) || (black && white)) continue

    const stone = black ? 1 : 2
    if (!eligible(board, line, stone, rule)) continue
    // Overlapping windows with the same two holes (e.g. XX..XX) give
    // only one winning reply after either hole is filled, not a fork.
    if (black + white === 3) {
      const holes = line.points.filter(at => !board[at])
      const key = `${stone}:${holes[0]}:${holes[1]}`
      if (threats.has(key)) continue
      threats.add(key)
    }

    const weight = weights[black + white]!
    const scores = stone === turn ? attack : defense
    balance += stone === turn ? weight : -weight
    for (const at of line.points) {
      if (!board[at]) scores[at] = scores[at]! + weight
    }
  }

  const blocks: Candidate[] = []
  const forks: Candidate[] = []
  const moves: Candidate[] = []
  let bestAttack = 0
  let bestDefense = 0
  for (let at = 0; at < area; at++) {
    if (board[at]) continue
    const own = attack[at]!
    const rival = defense[at]!
    if (own >= four) return { moves: [{ at, priority: mate }], value: mate }

    bestAttack = Math.max(bestAttack, own)
    bestDefense = Math.max(bestDefense, rival)
    const distance = Math.abs(at % size - middle) + Math.abs(Math.floor(at / size) - middle)
    const priority = own * 1.1 + rival + (rival >= 2 * three ? 5000 : 0) - distance / 20
    if (rival >= four) blocks.push({ at, priority })
    else if (own >= 2 * three) forks.push({ at, priority })
    else moves.push({ at, priority })
  }

  // Two different winning replies cannot both be covered in one move.
  const options = blocks.length ? blocks : forks.length ? forks : moves
  options.sort((a, b) => b.priority - a.priority)
  let value = balance + 2 * bestAttack - bestDefense
  if (blocks.length > 1) value = -mate + 1
  else if (!blocks.length && forks.length) value = mate - 2
  return { moves: options, value }
}

// Search the most promising continuations. Resolve forced blocks past the
// ordinary horizon so a checking move doesn't look like a win by itself.
function search(board: Cell[], turn: Stone, rule: Rule, depth: number, alpha: number, beta: number): number {
  const { moves, value } = analyze(board, turn, rule)
  if (!moves.length) return 0
  if (Math.abs(value) >= mate - 2) return value + Math.sign(value) * depth
  if (depth <= 0 && (moves.length > 1 || depth <= -3)) return value

  let best = -Infinity
  for (const { at } of moves.slice(0, 8)) {
    board[at] = turn
    const score = -search(board, other(turn), rule, depth - 1, -beta, -alpha)
    board[at] = 0
    best = Math.max(best, score)
    alpha = Math.max(alpha, score)
    if (alpha >= beta) break
  }
  return best
}

export function chooseMove(game: Game, level: Level): number {
  if (game.result) throw new Error('Cannot plan a move after the game ends')
  if (!game.moves.length) return center

  const { moves, value } = analyze(game.board, game.turn, game.rule)
  const first = moves[0]!
  if (moves.length === 1 || Math.abs(value) >= mate - 2) return first.at
  if (level === 'easy') {
    const limit = Math.min(6, moves.length)
    return moves[Math.floor(Math.random() * limit)]!.at
  }
  if (level === 'normal') return first.at

  const board = game.board.slice()
  let best = first.at
  let score = -Infinity
  for (const { at } of moves.slice(0, 12)) {
    board[at] = game.turn
    const next = -search(board, other(game.turn), game.rule, 3, -Infinity, -score)
    board[at] = 0
    if (next > score) {
      score = next
      best = at
    }
  }
  return best
}
