import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Match, type Difficulty, type MatchOptions } from '../src/match.ts'
import { planNine, type ComputerShot } from '../src/nine-ai.ts'
import { ball, rack, type Hit } from '../src/physics.ts'
import { headSpot } from '../src/table.ts'

const options: MatchOptions = {
  discipline: 'nine', names: ['Sam', ''], opener: 1, seconds: 30, raceTo: 3,
  computer: { difficulty: 'amateur', fast: false },
}

function position() {
  const match = new Match(options)
  match.hand = null
  match.breaking = false
  for (const b of match.balls.slice(1)) {
    b.pocket = 0
    b.fall = 1
  }
  match.balls[0] = ball(0, -0.35, 0)
  match.balls[9] = ball(9, 0.23, 0)
  return match
}

function plan(match: Match, level: Difficulty = 'amateur') {
  // Centre the random execution error to isolate route selection.
  const action = planNine(match, level, () => 0.5)
  assert.ok(action.type === 'shot')
  return action
}

function play(match: Match, shot: ComputerShot) {
  if (shot.place) assert.ok(match.place(0, shot.place))
  if (shot.push) match.togglePushOut()
  match.aim = shot.aim
  match.strike(shot.speed)
  const hits: Hit[] = []
  match.advance(30, hit => hits.push(hit))
  assert.ok(!match.rolling)
  return hits
}

test('trial breaks leave the live rack untouched and the real break follows the same rules', () => {
  const match = new Match(options)
  match.simulation.balls = rack([1, 2, 3, 4, 9, 5, 6, 7, 8])
  match.balls[0] = ball(0, 0, headSpot + 0.1)
  const original = structuredClone(match.balls)
  const shot = plan(match)
  assert.ok(shot.place && shot.place.z > headSpot)
  assert.deepEqual(match.balls, original)
  assert.equal(match.shots, 0)
  assert.ok(match.computerTurn)

  const hits = play(match, shot)
  assert.equal(hits[0]!.target, 1)
  assert.equal(match.stats[1].shots, 1)
  assert.equal(match.pushOut, 'available')
  assert.equal(match.computerTurn, false)
})

test('a legal combination can win the rack, but only an in-hand player can relocate the cue', () => {
  const combo = position()
  combo.balls[1] = ball(1, -0.04, 0)
  const shot = plan(combo)
  assert.equal(shot.place, null)
  assert.equal(play(combo, shot)[0]!.target, 1)
  assert.equal(combo.result, 'comboNine')
  assert.equal(combo.winner, 1)
  assert.ok(!combo.computerTurn)

  const hand = position()
  hand.hand = 'any'
  hand.balls[0] = ball(0, -0.45, 0)
  hand.balls[2] = ball(2, 0, 0)
  const placed = plan(hand)
  assert.ok(placed.place)
  play(hand, placed)
  assert.equal(hand.winner, 1)
})

test('position play leaves a second shot on the nine beside the cushion', () => {
  const match = position()
  match.balls[3] = ball(3, 0.16, 0)
  match.balls[9] = ball(9, 0.58, -0.1)
  play(match, plan(match, 'master'))
  assert.equal(match.result, 'ninePot')
  assert.ok(match.computerTurn)
  play(match, plan(match, 'master'))
  assert.equal(match.result, 'wonNine')
  assert.deepEqual(match.score, [0, 1])
})

test('the computer plays a cushion escape when blocked and handles both table choices', () => {
  const match = position()
  match.balls[0] = ball(0, 0, 0.65)
  match.balls[1] = ball(1, 0, -0.55)
  match.balls[7] = ball(7, 0, 0.3)
  match.balls[9] = ball(9, 0.2, 0.25)
  match.result = 'pushPlayed'
  assert.ok(match.computerTurn && !match.active)
  assert.equal(planNine(match, 'amateur').type, 'passBack')
  match.result = null
  const hits = play(match, plan(match))
  assert.equal(hits[0]!.type, 'rail')
  assert.equal(hits.find(hit => hit.type === 'ball')?.target, 1)
  assert.equal(match.stats[1].fouls, 0)

  const open = position()
  open.result = 'softBreak'
  assert.equal(planNine(open, 'amateur').type, 'accept')
})

test('a push-out is declared before the shot and the human can return the table', () => {
  const match = position()
  match.balls[0] = ball(0, 0, 0)
  match.balls[1] = ball(1, 0, -0.5)
  match.balls[7] = ball(7, 0, -0.06)
  match.balls[9] = ball(9, 0, -0.6)
  match.pushOut = 'available'
  const push = plan(match)
  assert.ok(push.push)
  play(match, push)
  assert.equal(match.result, 'pushPlayed')
  assert.ok(!match.computerTurn)
  match.choose('passBack')
  assert.ok(match.computerTurn)
  assert.ok(!plan(match).push)
})

test('a human concession during computer aim never awards the human a win', () => {
  assert.throws(() => new Match({ ...options, discipline: 'eight' }), RangeError)
  const match = new Match(options)
  match.concede()
  assert.deepEqual(match.score, [0, 1])
  match.nextRack()
  assert.ok(!match.computerTurn)
  assert.ok(match.elapse(30))
  assert.ok(match.computerTurn)
  assert.ok(match.elapse(30))
  assert.ok(!match.computerTurn)
})
