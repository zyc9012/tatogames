import assert from 'node:assert/strict'
import { test } from 'node:test'

import { prepareShot } from '../src/ai/computer.ts'
import { Match, type MatchOptions } from '../src/gameplay/match.ts'
import { ball } from '../src/simulation/physics.ts'
import { planSnooker } from '../src/ai/snooker-ai.ts'
import { colours, isColour, valueOf } from '../src/rules/snooker-balls.ts'
import { snookered } from '../src/rules/snooker.ts'
import { inD } from '../src/simulation/table.ts'

const options: MatchOptions = {
  discipline: 'snooker', names: ['Sam', ''], opener: 1, seconds: 30, raceTo: 3,
  computer: { difficulty: 'master', fast: false },
}

function position(ids: number[]) {
  const match = new Match(options)
  match.hand = null
  match.breaking = false
  for (const b of match.balls.slice(1)) {
    if (ids.includes(b.id)) continue
    b.pocket = 0
    b.fall = 1
  }
  return match
}

function plan(match: Match) {
  const { balls, frame, hand, breaking, turn, spinStrength } = match
  const input = structuredClone({ balls, frame: frame!, hand, breaking, turn, spinStrength })
  const action = planSnooker(input, 'master', () => 0.5)
  assert.deepEqual(input, structuredClone({ balls, frame, hand, breaking, turn, spinStrength }))
  return action
}

function play(match: Match) {
  const action = plan(match)
  assert.ok(action.type === 'shot')
  assert.ok(prepareShot(match, action))
  Object.assign(match.aim, action.aim)
  match.strike(action.speed)
  assert.equal(match.cue.vy, 0)
  match.advance(30, () => {})
  assert.ok(!match.rolling)
  return action
}

test('the opening plays from the D and the black decider returns to the D', () => {
  const opening = new Match(options)
  const stroke = play(opening)
  assert.ok(stroke.place && inD(stroke.place))
  assert.equal(opening.frame!.penalty, 0)

  const game = position([21])
  const frame = game.frame!
  frame.on = 21
  frame.points = [7, 0]
  game.balls[0] = ball(0, -0.32, 0)
  game.balls[21] = ball(21, 0.17, 0)
  play(game)
  assert.equal(game.result, 'blackTie')
  assert.deepEqual(frame.points, [7, 7])
  if (!game.computerTurn) game.choose('passBack')
  else {
    const choice = plan(game)
    assert.ok(choice.type === 'accept')
    game.choose(choice.type)
  }
  assert.ok(game.computerTurn)
  const decider = play(game)
  assert.ok(decider.place && inD(decider.place))
  assert.equal(game.result, 'lastBlack')
  assert.equal(game.winner, 1)
})

test('the last red still earns a nominated colour before clearing yellow through black', () => {
  const game = position([1, ...colours])
  const frame = game.frame!
  game.balls[0] = ball(0, -0.32, 0)
  game.balls[1] = ball(1, 0.17, 0)
  game.balls[19]!.z = 0.52
  play(game)
  assert.equal(frame.on, 'colour')
  const { colour } = play(game)
  assert.ok(colour && isColour(colour))
  assert.equal(game.balls[colour]!.pocket, null)
  assert.equal(frame.run, 1 + valueOf(colour))

  for (const id of colours) {
    assert.equal(frame.on, id)
    assert.equal(play(game).colour, undefined)
    assert.ok(game.balls[id]!.pocket !== null)
  }
  assert.equal(game.winner, 1)
  assert.equal(game.stats[1].high, 28 + valueOf(colour))
})

test('a free blue scores as the obstructed red, returns to its spot and allows a colour', () => {
  const game = position([1, 19, 21])
  game.turn = 0
  game.balls[0] = ball(0, -0.32, 0)
  game.balls[1] = ball(1, 0.4, 0.08)
  game.aim.angle = Math.PI / 2
  game.strike(0.1)
  game.advance(20, () => {})
  const frame = game.frame!
  assert.ok(frame.freeBall && game.computerTurn)
  const choice = plan(game)
  assert.ok(choice.type === 'accept')
  game.choose(choice.type)
  assert.equal(play(game).colour, 19)
  assert.deepEqual(frame.points, [0, 5])
  assert.equal(game.balls[19]!.pocket, null)
  assert.equal(frame.on, 'colour')
})

test('the computer only requests a replacement for a clear miss and keeps the penalty points', () => {
  const game = new Match({ ...options, opener: 0 })
  const initial = structuredClone(game.balls)
  game.strike(0.6)
  game.advance(15, () => {})
  const frame = game.frame!
  assert.ok(frame.replay?.fullHit)
  const choice = plan(game)
  assert.ok(choice.type === 'replace')
  frame.replay.fullHit = false
  assert.equal(plan(game).type, 'passBack')
  frame.replay.fullHit = true
  game.choose(choice.type)
  assert.equal(game.turn, 0)
  assert.deepEqual(game.balls, initial)
  assert.deepEqual(frame.points, [0, 4])
})

test('the same clearance favours a snooker instead of a pot when the deficit exceeds the points left', () => {
  for (const deficit of [0, 36]) {
    const game = position([...colours])
    const frame = game.frame!
    frame.on = 16
    frame.points = [deficit, 0]
    game.balls[0] = ball(0, -0.32, 0)
    game.balls[16] = ball(16, 0.17, 0)
    game.balls[19]!.z = 0.52
    play(game)
    if (deficit) {
      assert.equal(game.result, 'noPot')
      assert.equal(frame.on, 16)
      assert.ok(snookered(game.balls, frame.on))
    } else {
      assert.equal(game.result, 'pot')
      assert.equal(frame.on, 17)
    }
  }
})
