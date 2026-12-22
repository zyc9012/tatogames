import assert from 'node:assert/strict'
import { test } from 'node:test'

import { chooseMove } from '../src/ai/search.ts'
import { Game } from '../src/gameplay/board.ts'

test('each level blocks an internal gap and takes its own immediate win first', () => {
  for (const level of ['easy', 'normal', 'hard'] as const) {
    const block = new Game('freestyle', [28, 0, 42, 2, 70, 4, 84])
    assert.equal(chooseMove(block, level), 56)

    const win = new Game('exact', [0, 45, 1, 46, 3, 47, 4, 48])
    assert.equal(chooseMove(win, level), 2)
  }
})

test('an overline wins in freestyle but must not distract from a real threat in exact five', () => {
  const moves = [105, 0, 106, 1, 107, 2, 109, 3, 110, 20]
  for (const level of ['easy', 'normal', 'hard'] as const) {
    assert.equal(chooseMove(new Game('freestyle', moves), level), 108)
    assert.equal(chooseMove(new Game('exact', moves), level), 4)
  }
})

test('the search can create an open four and defend one without mutating the live board', () => {
  const fork = new Game('exact', [109, 0, 110, 2, 112, 4])
  assert.equal(chooseMove(fork, 'hard'), 111)

  const threat = new Game('freestyle', [112, 97, 113, 96, 114])
  const original = [...threat.board]
  assert.ok([111, 115].includes(chooseMove(threat, 'hard')))
  assert.deepEqual(threat.board, original)
})

test('a pair of overlapping windows with the same two gaps is not a forced win', () => {
  const game = new Game('freestyle', [0, 28, 1, 82, 4, 163, 5, 211, 94, 30, 95, 40, 96, 63])
  assert.ok([93, 97].includes(chooseMove(game, 'hard')))
})
