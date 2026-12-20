import assert from 'node:assert/strict'
import { test } from 'node:test'

import { chainMines, inBlast, Score } from '../src/rules.ts'

test('a charge ignites a connected chain once, even if two mines reach the same neighbor', () => {
  const a = { x: 20, y: 0 }
  const b = { x: 80, y: 0 }
  const c = { x: 40, y: 60 }
  const d = { x: 150, y: 0 }
  const distant = { x: 300, y: 0 }
  const mines = chainMines({ x: 0, y: 0 }, [distant, d, b, c, a])

  assert.deepEqual(mines, [a, b, c, d])
})

test('blasts reach a long hull at its edge but miss just outside a rounded corner', () => {
  const hull = { x: 110, y: 100, width: 130, height: 24 }
  assert.ok(inBlast({ x: 80, y: 100 }, 30, hull))
  assert.ok(!inBlast({ x: 80, y: 95 }, 30, hull))
})

test('one multi-kill earns one hit, the interception and mine bonuses, and the multi-kill bonus', () => {
  const score = new Score()
  score.shots = 2
  score.hit(500, 2, [{ kind: 'patrol', byMine: false }, { kind: 'scout', byMine: true }])

  assert.equal(score.points, 100 + 100 + 400 + 300 + 500)
  assert.equal(score.accuracy, 50)
  assert.deepEqual(score.stars, [true, false, true])

  score.shots++
  score.hit(2000, 0, [])

  assert.deepEqual(score.stars, [true, true, true])
  assert.equal(score.sunk, 2)
})

test('combo caps at five; intercepts do not extend the four-second kill window', () => {
  const score = new Score()
  const kill = [{ kind: 'patrol' as const, byMine: false }]
  for (let n = 1; n <= 6; n++) score.hit(n * 4000, 0, kill)

  assert.equal(score.combo, 5)

  score.hit(27000, 1, [])
  score.hit(28001, 0, kill)

  assert.equal(score.combo, 1)
  assert.equal(score.bestCombo, 5)
})
