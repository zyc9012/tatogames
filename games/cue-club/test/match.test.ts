import assert from 'node:assert/strict'
import { test } from 'node:test'

import { judge } from '../src/rules/eight-ball.ts'
import { Match, type MatchOptions } from '../src/gameplay/match.ts'
import { ball, canPlace, rack } from '../src/simulation/physics.ts'
import { ShotLog, spotBall } from '../src/rules/shared.ts'
import { headSpot, radius } from '../src/simulation/table.ts'

const options: MatchOptions = { names: ['Lin', 'Sam'], opener: 0, raceTo: 1, seconds: 0 }
const silent = () => {}

function pot(match: Match, id: number, pocket?: number) {
  match.balls[0] = ball(0, -0.32, 0)
  match.balls[id] = ball(id, 0.18, 0)
  match.aim.angle = Math.PI / 2
  if (pocket !== undefined) match.call = { ball: id, pocket }
  else assert.deepEqual(match.automaticCall, { ball: id, pocket: 4 })
  match.strike(2.5)
  match.advance(15, silent)
  assert.equal(match.balls[id]!.pocket, 4)
}

function fixedRack(settings = options) {
  const match = new Match(settings)
  const cue = match.cue
  match.simulation.balls = rack()
  match.balls[0] = cue
  return match
}

function openTable() {
  const match = fixedRack()
  match.strike(5)
  match.advance(15, silent)
  assert.equal(match.result, 'dryBreak')
  assert.equal(match.turn, 1)
  assert.equal(match.group, null)
  match.simulation.balls = rack()
  return match
}

test('the break counts distinct object balls, not cushion contacts or the cue ball', () => {
  const match = new Match(options)
  const log = new ShotLog()
  const start = { balls: match.balls, call: match.call }
  const rail = (id: number) => log.record({ type: 'rail', ball: id, target: 1, speed: 2 }, 0)

  rail(5)
  log.record({ type: 'ball', ball: 0, target: 7, speed: 4 }, 0)
  for (const id of [0, 1, 2, 2, 3]) rail(id)
  assert.equal(judge(match, start, log), 'shortBreak')
  rail(4)
  assert.equal(judge(match, start, log), 'dryBreak')
  log.pockets.set(6, 3)
  assert.equal(judge(match, start, log), 'breakPot')
  log.pockets.set(8, 0)
  assert.equal(judge(match, start, log), 'breakEight')
  log.pockets.set(0, 1)
  assert.equal(judge(match, start, log), 'breakEightScratch')
})

test('the incoming player can accept an illegal break or choose either breaker', () => {
  for (const choice of ['accept', 'takeBreak', 'giveBreak'] as const) {
    const match = new Match(options)
    assert.ok(match.cue.z > headSpot)
    assert.equal(match.canPlace(0, { x: 0, z: headSpot }), false)
    assert.ok(match.place(0, { x: 0.2, z: headSpot + 0.1 }))
    assert.equal(match.place(1, { x: 0, z: 1 }), false)
    match.strike(0.5)
    match.advance(10, silent)
    assert.equal(match.result, 'shortBreak')
    assert.equal(match.canStrike, false)
    assert.equal(match.turn, 1)
    match.choose(choice)
    assert.equal(match.turn, choice === 'giveBreak' ? 0 : 1)
    assert.equal(match.breaking, choice !== 'accept')
    assert.equal(match.hand, choice === 'accept' ? null : 'head')
    assert.equal(match.group, null)
    assert.deepEqual(match.score, [0, 0])
  }
})

test('an eight on the break gives the right player a choice, not a win or loss', () => {
  for (const scratch of [false, true]) {
    // A fixed order reproduces these two breaks independently of the match shuffle.
    const match = fixedRack()
    match.aim.angle = scratch ? 0.038 : -0.0342
    match.aim.side = scratch ? -0.12 : -0.24
    match.aim.top = scratch ? 0.3 : 0
    match.strike(9.5)
    match.advance(24, silent)

    assert.equal(match.result, scratch ? 'breakEightScratch' : 'breakEight')
    assert.equal(match.turn, scratch ? 1 : 0)
    assert.equal(match.winner, null)
    assert.equal(match.canStrike, false)
    match.choose('spot')
    assert.equal(match.balls[8]!.pocket, null)
    assert.ok(canPlace(match.balls, 8, match.balls[8]!))
    assert.equal(match.hand, scratch ? 'head' : null)
    assert.equal(match.group, null)
    assert.ok(match.active)
  }
})

test('automatic calls assign a group and win only on a separate legal eight', () => {
  const match = openTable()
  assert.equal(match.canStrike, false)
  assert.equal(match.canCall(8), false)
  assert.equal(match.place(0, { x: 0, z: 0.2 }), false)
  assert.throws(() => match.strike(2), /not ready/)

  for (let id = 1; id <= 7; id++) {
    assert.equal(match.canCall(8), false)
    pot(match, id)
    assert.equal(match.turn, 1)
    assert.equal(match.groupFor(0), 'stripes')
    assert.equal(match.groupFor(1), 'solids')
    assert.equal(match.canCall(9), false)
  }

  assert.ok(match.canCall(8))
  pot(match, 8)
  assert.equal(match.winner, 1)
  assert.equal(match.result, 'wonEight')
  assert.ok(match.finished)
  assert.deepEqual(match.score, [0, 1])
  assert.equal(match.stats[1].made, 8)
  assert.equal(match.canStrike, false)
  assert.throws(() => match.nextRack())
})

test('automatic calls never skip a blocker, override safety or apply to the break', () => {
  const match = fixedRack()
  match.aim.angle = Math.PI / 2
  match.balls[3] = ball(3, 0.2, match.cue.z)
  assert.equal(match.automaticCall, null)

  const game = openTable()
  pot(game, 1)
  game.balls[0] = ball(0, -0.32, 0)
  game.balls[2] = ball(2, 0.18, 0)
  for (const id of [8, 12]) {
    const original = game.balls[id]!
    game.balls[id] = ball(id, 0, 0)
    assert.equal(game.automaticCall, null)
    assert.equal(game.canStrike, false)
    game.balls[id] = original
  }

  game.balls[12] = ball(12, 0, 0)
  game.balls[12].pocket = 2
  assert.deepEqual(game.automaticCall, { ball: 2, pocket: 4 })
  game.toggleSafety()
  assert.equal(game.automaticCall, null)
  assert.ok(game.canStrike)
  game.strike(2.5)
  game.advance(15, silent)
  assert.equal(game.result, 'safeTurn')
})

test('a missed call and a declared safety pass play without assigning groups or returning pots', () => {
  const match = openTable()
  pot(match, 11, 3)
  assert.equal(match.result, 'missedCall')
  assert.equal(match.turn, 0)
  assert.equal(match.group, null)
  assert.equal(match.hand, null)

  match.call = { ball: 3, pocket: 4 }
  match.toggleSafety()
  assert.deepEqual(match.call, { ball: null, pocket: null })
  match.balls[0] = ball(0, -0.32, 0)
  match.balls[3] = ball(3, 0.18, 0)
  match.aim.angle = Math.PI / 2
  match.strike(2.5)
  match.advance(12, silent)
  assert.equal(match.result, 'safeTurn')
  assert.equal(match.balls[3]!.pocket, 4)
  assert.equal(match.group, null)
  assert.equal(match.turn, 1)
  assert.equal(match.hand, null)
})

test('wrong first contact, no rail after contact and head-string fouls use ordered events', () => {
  const turn = { group: 'solids', breaking: false, safety: false, hand: null } as const
  const setup = { balls: rack(), call: { ball: 3, pocket: 1 } }
  const log = new ShotLog()
  log.record({ type: 'rail', ball: 0, target: 1, speed: 2 }, 1)
  log.record({ type: 'ball', ball: 3, target: 0, speed: 1 }, 0.9)
  assert.equal(judge(turn, setup, log), 'noRail')
  log.record({ type: 'rail', ball: 0, target: 1, speed: 1 }, 0.8)
  assert.equal(judge(turn, setup, log), 'missedCall')
  setup.balls[3]!.z = 0.85
  assert.equal(judge({ ...turn, hand: 'head' }, setup, log), 'headFoul')
  log.pockets.set(3, 1)
  log.first = 10
  assert.equal(judge(turn, setup, log), 'wrongFirst')
  assert.equal(judge({ ...turn, group: null }, setup, log), 'calledPot')
})

test('a foul gives the incoming player ball in hand until the next stroke', () => {
  const match = openTable()
  match.toggleSafety()
  match.strike(0.35)
  match.advance(10, silent)
  assert.equal(match.result, 'noContact')
  assert.equal(match.hand, 'any')
  assert.ok(match.place(0, { x: -0.32, z: 0 }))
  assert.ok(!match.place(0, match.balls[8]!))
  pot(match, 5)
  assert.equal(match.hand, null)
  assert.equal(match.turn, 0)
  assert.equal(match.group, 'solids')
})

test('a scratch respots the cue for the opponent and an early eight ends the match', () => {
  const match = openTable()
  match.balls[0] = ball(0, 0.44, 0)
  match.aim.angle = Math.PI / 2
  match.toggleSafety()
  match.strike(1.8)
  match.advance(10, silent)
  assert.equal(match.result, 'cueScratch')
  assert.equal(match.cue.pocket, null)
  assert.equal(match.turn, 0)
  assert.equal(match.hand, 'any')
  assert.ok(match.place(0, { x: -0.32, z: 0 }))

  match.balls[8] = ball(8, 0.18, 0)
  match.call = { ball: 1, pocket: 4 }
  match.strike(2.5)
  match.advance(12, silent)
  assert.equal(match.result, 'earlyEight')
  assert.equal(match.winner, 1)
  assert.ok(match.finished)
  assert.equal(match.canPlace(0, { x: 0, z: 0 }), false)
})

test('early eight, wrong pocket and scratch with the eight all lose the rack', () => {
  const turn = { group: 'stripes', breaking: false, safety: false, hand: null } as const
  const start = { balls: rack(), call: { ball: 8, pocket: 4 } }
  const log = new ShotLog()
  log.first = 8
  log.pockets.set(8, 4)
  log.pockets.set(9, 3)
  assert.equal(judge(turn, start, log), 'earlyEight')
  for (const b of start.balls.slice(9)) b.pocket = 1

  assert.equal(judge(turn, start, log), 'wonEight')
  log.pockets.set(8, 1)
  assert.equal(judge(turn, start, log), 'wrongEight')
  log.pockets.set(0, 0)
  assert.equal(judge(turn, start, log), 'scratchEight')
})

test('the eight is spotted on the long string without disturbing an occupied foot spot', () => {
  const balls = [ball(0, 0, -headSpot - 2 * radius), ball(1, 0, -headSpot)]
  for (let id = 2; id <= 8; id++) balls.push(ball(id, 0.4, id * 0.1))
  balls[8]!.pocket = 4
  spotBall(balls, 8)
  assert.equal(balls[1]!.z, -headSpot)
  assert.equal(balls[8]!.x, 0)
  assert.ok(balls[8]!.z < -headSpot - 4 * radius)
  assert.ok(canPlace(balls, 8, balls[8]!))
})

test('a race alternates breaks, counts timeouts only on live turns and ends at the target', () => {
  const match = fixedRack({ ...options, raceTo: 3, seconds: 30, opener: 1 })
  assert.ok(match.elapse(30))
  assert.equal(match.turn, 0)
  assert.equal(match.stats[1].fouls, 1)
  match.strike(5)
  assert.equal(match.elapse(60), false)
  match.advance(15, silent)
  assert.ok(match.elapse(31))
  assert.equal(match.hand, 'any')
  assert.equal(match.turn, 0)

  match.concede()
  assert.equal(match.elapse(60), false)
  assert.deepEqual(match.score, [0, 1])
  match.nextRack()
  assert.equal(match.turn, 0)
  match.concede()
  match.nextRack()
  assert.equal(match.turn, 1)
  match.elapse(30)
  match.concede()
  assert.equal(match.finished, true)
  assert.equal(match.winner, 1)
  assert.deepEqual(match.score, [0, 3])
})
