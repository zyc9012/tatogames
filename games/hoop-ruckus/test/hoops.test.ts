import assert from 'node:assert/strict'
import { test } from 'node:test'

import { hoopX } from '../src/simulation/court.ts'
import type { Match } from '../src/simulation/match.ts'
import { idle, type Player } from '../src/simulation/player.ts'
import { give, practice, shoot } from './practice.ts'

// Lets a shot fall straight down the middle of the stack from above the top board.
function drop(match: Match, by: Player, value: number) {
  match.holder = null
  match.last = by
  Object.assign(match.ball, { x: hoopX, y: 5.7, z: 0, vx: 0, vy: 0, vz: 0 })
  match.ball.release('shot')
  match.shot = { by, value, late: 0, skill: null }
}

test('a ball scores for every hoop it drops through, up to all six', () => {
  for (const [value, all, points] of [[2, false, 6], [3, false, 9], [2, true, 12]] as const) {
    const { match, me } = practice({}, 0, true)
    if (all) {
      for (const hoop of match.hoops) {
        if (hoop.perch!.side === 1) hoop.perch = { side: 0, board: hoop.perch!.board, slot: 1 }
      }
      assert.equal(match.stack(1).length, 0)
    }

    drop(match, me, value)
    match.advance(3)
    assert.deepEqual(match.score, [points, 0])
    assert.equal(me.stats.points, points)
    assert.equal(me.stats.threes, value === 3 ? 1 : 0)

    const counted = match.drain().filter(cue => cue.type === 'score' || cue.type === 'stack')
    assert.deepEqual(counted.map(cue => cue.hoops), Array.from({ length: all ? 6 : 3 }, (_, i) => i + 1))
  }
})

test('a walking dunk reaches the lowest board, a run the middle and a Cannonball the top', () => {
  for (const [how, points] of [['walk', 2], ['run', 4], ['cannonball', 6]] as const) {
    const { match, me } = practice({}, how === 'cannonball' ? 1 : 0, true)
    give(match, me, hoopX - (how === 'walk' ? 1 : how === 'run' ? 1.7 : 5), 0)
    if (how !== 'walk') Object.assign(me, { running: true, vx: me.topSpeed, runUp: how === 'run' ? 0 : 4 })

    match.advance(0.03, how === 'walk' ? shoot : { ...idle, x: 1, run: true, shoot: true })
    assert.equal(me.action, 'dunk', how)
    match.advance(3)
    assert.equal(match.score[0], points, how)
    assert.equal(me.stats.dunks, 1)
  }
})

test('every hoop still counts when the clock runs out on the way down', () => {
  const { match, me } = practice({}, 0, true)
  drop(match, me, 2)
  match.clock = 0.3
  match.advance(0.45)
  assert.equal(match.clock > 0 && match.score[0] === 0, false)
  match.advance(2.5)
  assert.deepEqual(match.score, [6, 0])
  assert.equal(match.winner, 0)
})
