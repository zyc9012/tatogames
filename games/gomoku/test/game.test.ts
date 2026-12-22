import assert from 'node:assert/strict'
import { test } from 'node:test'

import { area, Game, IllegalMove, size } from '../src/gameplay/board.ts'
import { Match } from '../src/gameplay/match.ts'

function alternate(black: number[], white: number[]) {
  return black.flatMap((point, i) => i < white.length ? [point, white[i]!] : [point])
}

test('five wins in every direction, but adjacent array entries on different rows do not connect', () => {
  for (const line of [
    [0, 1, 2, 3, 4], [14, 29, 44, 59, 74], [0, 16, 32, 48, 64], [14, 28, 42, 56, 70],
  ]) {
    const game = new Game('exact', alternate(line, [122, 124, 126, 128]))
    assert.equal(game.result?.winner, 1)
    assert.deepEqual(game.result.line, line)
  }
  assert.equal(new Game('freestyle', alternate([12, 13, 14, 15, 16], [32, 45, 60, 77])).result, null)
})

test('closing an internal gap into six wins only in freestyle, unless it also makes an exact five', () => {
  const black = [105, 106, 107, 109, 110]
  const white = [0, 2, 4, 6, 8]
  const six = alternate([...black, 108], white)
  const game = new Game('freestyle', six)
  assert.deepEqual(game.result, { winner: 1, line: [105, 106, 107, 108, 109, 110] })
  assert.equal(new Game('exact', six).result, null)

  const crossing = alternate([...black, 48, 63, 78, 93, 108], [...white, 10, 12, 14, 30])
  assert.deepEqual(new Game('exact', crossing).result, { winner: 1, line: [48, 63, 78, 93, 108] })
})

test('the referee rejects invalid, repeated, stale and post-game moves without changing history', () => {
  const game = new Game('freestyle', [112])
  for (const at of [-1, 1.5, area, 112]) {
    assert.throws(() => game.play({ at, stone: 2, ply: 1 }), IllegalMove)
  }
  assert.throws(() => game.play({ at: 0, stone: 2, ply: 0 }), IllegalMove)
  assert.throws(() => game.play({ at: 0, stone: 1, ply: 1 }), IllegalMove)
  assert.deepEqual(game.moves, [112])

  const moves = alternate([0, 2, 4, 6, 8], [30, 31, 32, 33, 34])
  assert.equal(new Game('exact', moves).result?.winner, 2)
  assert.throws(() => new Game('exact', [...moves, 37]), IllegalMove)
})

test('a full board with alternating pairs and offset rows is a draw', () => {
  const black: number[] = []
  const white: number[] = []
  for (let at = 0; at < area; at++) {
    const pattern = (at % size + 2 * Math.floor(at / size)) % 4
    if (pattern < 2) black.push(at)
    else white.push(at)
  }
  const game = new Game('freestyle', alternate(black, white))
  assert.deepEqual(game.result, { winner: 0, line: [] })
})

test('undo restores the human decision, keeps a computer opening, and takes one stone in local play', () => {
  const options = { mode: 'computer', level: 'normal', rule: 'exact', human: 2 } as const
  for (const moves of [[112, 97], [112, 97, 98]]) {
    const match = new Match(options, moves)
    match.undo()
    assert.deepEqual(match.game.moves, [112])
    assert.ok(!match.canUndo && !match.computerTurn)
  }

  const local = new Match({ ...options, mode: 'local' }, [0, 15, 1, 16, 2, 17, 3, 18, 4])
  local.undo()
  assert.equal(local.game.result, null)
  assert.equal(local.game.moves.length, 8)
  assert.equal(local.game.turn, 1)
})
