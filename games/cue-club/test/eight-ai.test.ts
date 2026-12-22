import assert from 'node:assert/strict'
import { test } from 'node:test'

import { prepareShot } from '../src/ai/computer.ts'
import { planEight } from '../src/ai/eight-ai.ts'
import { Match, type MatchOptions } from '../src/gameplay/match.ts'
import { ball, rack, type Hit } from '../src/simulation/physics.ts'
import { headSpot } from '../src/simulation/table.ts'

const options: MatchOptions = {
  discipline: 'eight', names: ['Sam', ''], opener: 1, raceTo: 3, seconds: 30,
  computer: { difficulty: 'master', fast: false },
}

function openTable() {
  const game = new Match(options)
  game.hand = null
  game.breaking = false
  for (const b of game.balls.slice(1)) {
    b.pocket = 0
    b.fall = 1
  }
  game.balls[0] = ball(0, -0.35, 0)
  game.balls[8] = ball(8, 0.58, -0.1)
  return game
}

function play(game: Match) {
  const before = structuredClone(game.balls)
  const plan = planEight(game, options.computer!.difficulty, () => 0.5)
  assert.deepEqual(game.balls, before)
  assert.ok(plan.type === 'shot')
  assert.ok(prepareShot(game, plan))
  const declaration = { ...game.call }
  game.aim = plan.aim
  game.strike(plan.speed)
  assert.deepEqual(game.previous!.call, declaration)
  const hits: Hit[] = []
  game.advance(30, hit => hits.push(hit))
  assert.ok(!game.rolling)
  return { plan, hits }
}

test('the computer takes either open group and calls the eight on a separate stroke', () => {
  for (const id of [3, 11]) {
    const game = openTable()
    const other = id === 3 ? 10 : 6
    game.balls[id] = ball(id, 0.16, 0)
    game.balls[other] = ball(other, -0.45, -0.5)
    const { plan } = play(game)
    assert.deepEqual(plan.call, { ball: id, pocket: 4 })
    assert.equal(plan.place, null)
    assert.equal(game.group, id === 3 ? 'solids' : 'stripes')
    assert.ok(game.computerTurn)
    assert.equal(game.winner, null)

    const finish = play(game)
    assert.deepEqual(finish.plan.call, { ball: 8, pocket: game.balls[8]!.pocket })
    assert.equal(game.result, 'wonEight')
    assert.equal(game.winner, 1)
  }
})

test('an in-hand computer plays from behind the line and declares safety on a rail-first escape', () => {
  const game = openTable()
  game.balls[1] = ball(1, 0.16, 0)
  game.balls[2] = ball(2, 0, 0.98)
  game.balls[9] = ball(9, 0, 0.2)
  game.balls[8] = ball(8, -0.3, -0.6)
  game.call = { ball: 1, pocket: 4 }
  game.aim.angle = Math.PI / 2
  game.strike(2.5)
  game.advance(20, () => {})
  assert.equal(game.group, 'solids')
  game.hand = 'head'
  game.balls[0] = ball(0, 0, 0.69)
  const { plan, hits } = play(game)
  assert.ok(plan.place && plan.place.z > headSpot)
  assert.equal(hits[0]!.type, 'rail')
  assert.equal(hits.find(hit => hit.type === 'ball')?.target, 2)
  assert.equal(plan.call, 'safety')
  assert.equal(game.result, 'safeTurn')
  assert.equal(game.hand, null)
  assert.equal(game.turn, 0)
})

test('the incoming computer handles a short break and a scratch with the eight', () => {
  for (const scratch of [true, false]) {
    const game = new Match({ ...options, opener: 0 })
    const cue = game.cue
    game.simulation.balls = rack()
    game.balls[0] = cue
    if (scratch) Object.assign(game.aim, { angle: 0.038, side: -0.12, top: 0.3 })
    game.strike(scratch ? 9.5 : 0.5)
    game.advance(30, () => {})
    assert.equal(game.result, scratch ? 'breakEightScratch' : 'shortBreak')
    assert.ok(game.computerTurn && game.decision)
    const action = planEight(game, 'amateur')
    assert.ok(action.type !== 'shot')
    game.choose(action.type)
    assert.ok(game.active && game.computerTurn)
    assert.equal(game.balls[8]!.pocket, null)
    assert.equal(game.breaking, !scratch)
    assert.equal(game.hand, 'head')
  }
})
