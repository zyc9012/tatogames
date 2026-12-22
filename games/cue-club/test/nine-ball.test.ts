import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Match, type MatchOptions } from '../src/gameplay/match.ts'
import { judgeNine, lowestBall } from '../src/rules/nine-ball.ts'
import { ball, canPlace, rack } from '../src/simulation/physics.ts'
import { Practice } from '../src/gameplay/practice.ts'
import { ShotLog, spotBall } from '../src/rules/shared.ts'
import { headSpot, radius } from '../src/simulation/table.ts'

const options: MatchOptions = { discipline: 'nine', names: ['A', 'B'], opener: 0, raceTo: 3, seconds: 30 }

function shoot(game: Match | Practice, speed: number) {
  game.strike(speed)
  game.advance(20, () => {})
  assert.ok(!game.rolling)
}

function breakAt(speed: number, angle = 0) {
  const match = new Match(options)
  // Fix the order for reproducible breaks without moving the cue onto the line.
  const cue = match.cue
  match.simulation.balls = rack([1, 2, 3, 4, 9, 5, 6, 7, 8])
  match.balls[0] = cue
  match.aim.angle = angle
  shoot(match, speed)
  return match
}

function lineUpNine(match: Match) {
  for (const b of match.balls.slice(1)) {
    b.pocket = 0
    b.fall = 1
  }
  match.balls[0] = ball(0, -0.35, 0)
  match.balls[9] = ball(9, 0.23, 0)
  match.aim.angle = Math.PI / 2
}

test('practice and matches use a tight diamond with the one leading and the nine on the foot spot', () => {
  for (const game of [new Practice('nine'), new Match(options)]) {
    const rows = new Map<number, number>()
    for (const b of game.balls.slice(1)) {
      assert.equal(game.balls[b.id], b)
      assert.ok(canPlace(game.balls, b.id, b))
      rows.set(b.z, (rows.get(b.z) ?? 0) + 1)
    }
    const depths = [...rows.keys()].sort((a, b) => b - a)
    assert.deepEqual(depths.map(z => rows.get(z)), [1, 2, 3, 2, 1])
    assert.equal(game.balls[1]!.z, depths[0])
    assert.equal(game.balls[9]!.z, -headSpot)
    assert.equal(game.balls[9]!.x, 0)
    assert.equal(game.automaticCall, null)
  }
})

test('a weak break is a foul, while a three-ball shortfall offers the table without ball in hand', () => {
  const weak = breakAt(2.5)
  assert.equal(weak.result, 'weakBreak')
  assert.equal(weak.hand, 'any')
  assert.equal(weak.pushOut, null)
  assert.ok(weak.place(0, { x: 0.25, z: 0 }))

  for (const choice of ['accept', 'passBack'] as const) {
    const match = breakAt(5)
    assert.equal(match.result, 'softBreak')
    assert.equal(match.turn, 1)
    assert.equal(match.hand, null)
    assert.equal(match.canStrike, false)
    assert.equal(match.elapse(60), false)
    match.choose(choice)
    assert.equal(match.turn, choice === 'accept' ? 1 : 0)
    assert.equal(match.pushOut, choice === 'accept' ? null : 'available')
    assert.ok(match.canStrike)
  }
})

test('a ball crossing and dropping counts once; the nine can win on a qualifying break', () => {
  const match = new Match(options)
  const log = new ShotLog()
  log.first = 1
  log.pockets.set(9, 0)
  assert.equal(judgeNine(match, match.balls, log, new Set([9, 3])), 'softBreak')
  assert.equal(judgeNine(match, match.balls, log, new Set([9, 3, 4])), 'goldenBreak')

  const short = breakAt(7.55, 0.02484)
  assert.equal(short.result, 'softBreak')
  assert.ok(short.spottedNine)
  assert.equal(short.balls[9]!.pocket, null)
  assert.equal(short.winner, null)

  const golden = breakAt(9.5, 0.027)
  assert.equal(golden.result, 'goldenBreak')
  assert.equal(golden.winner, 0)
  assert.deepEqual(golden.score, [1, 0])
  assert.equal(golden.pushOut, null)
})

test('a push-out is optional on the second stroke and gives the opponent a single play-or-pass choice', () => {
  for (const [speed, player] of [[9.5, 0], [8, 1]] as const) {
    const match = breakAt(speed)
    assert.equal(match.turn, player)
    assert.ok(match.canStrike)
    assert.equal(match.pushOut, 'available')
    match.togglePushOut()
    match.togglePushOut()
    assert.equal(match.pushOut, 'available')
    match.togglePushOut()
    shoot(match, 0.12)
    assert.equal(match.result, 'pushPlayed')
    assert.equal(match.hand, null)
    assert.equal(match.turn, 1 - player)
    assert.equal(match.elapse(31), false)
    assert.throws(() => match.strike(1), /not ready/)
    match.choose(player ? 'passBack' : 'accept')
    assert.equal(match.turn, 1)
    match.togglePushOut()
    assert.equal(match.pushOut, null)
    assert.ok(match.canStrike)
  }
})

test('a pushed or illegally potted nine is spotted, but a scratch still fouls on a push', () => {
  for (const push of [false, true]) {
    const match = breakAt(9.5)
    lineUpNine(match)
    match.balls[2] = ball(2, 0, -headSpot)
    if (push) match.togglePushOut()
    shoot(match, 2.8)
    assert.equal(match.result, push ? 'pushPlayed' : 'wrongFirst')
    assert.equal(match.winner, null)
    assert.ok(match.spottedNine)
    assert.ok(match.balls[9]!.z < -headSpot)
    assert.ok(canPlace(match.balls, 9, match.balls[9]!))
    assert.equal(match.hand, push ? null : 'any')
  }

  const scratch = breakAt(9.5)
  lineUpNine(scratch)
  scratch.aim.angle = -Math.PI / 2
  scratch.togglePushOut()
  shoot(scratch, 2)
  assert.equal(scratch.result, 'cueScratch')
  assert.ok(!scratch.decision && scratch.cue.pocket === null)
  assert.equal(scratch.hand, 'any')
})

test('a break scratch returns only the nine and a spot never freezes it to the cue ball', () => {
  const match = breakAt(8, 0.03888)
  assert.equal(match.result, 'cueScratch')
  assert.equal(match.hand, 'any')
  assert.equal(match.pushOut, null)
  assert.ok(match.spottedNine)
  assert.deepEqual(match.balls.filter(b => b.pocket !== null).map(b => b.id), [7])

  lineUpNine(match)
  match.balls[9]!.pocket = 4
  match.balls[0] = ball(0, 0, -headSpot + 2 * radius)
  spotBall(match.balls, 9)
  const nine = match.balls[9]!
  assert.ok(nine.z < -headSpot && nine.z > -headSpot - 0.002)
  assert.ok(match.cue.z - nine.z > 2 * radius + 1e-6)
})

test('a lowest-ball combination wins without a call and the next rack alternates the break', () => {
  const match = breakAt(8)
  lineUpNine(match)
  match.balls[1] = ball(1, -0.04, 0)
  match.balls[5] = ball(5, 0.1, 0.5)
  assert.equal(lowestBall(match.balls), 1)
  assert.equal(match.canCall(1), false)
  match.toggleSafety()
  assert.equal(match.safety, false)
  shoot(match, 2.8)
  assert.equal(match.result, 'comboNine')
  assert.equal(match.winner, 1)

  match.nextRack()
  assert.equal(match.turn, 1)
  assert.ok(match.breaking)
  assert.equal(match.balls.length, 10)
  assert.equal(match.hand, 'head')
})

test('jumping over the cushion gives ball in hand and resets elevation for the next player', () => {
  const match = breakAt(8)
  lineUpNine(match)
  match.aim.elevation = Math.PI / 4
  match.aim.angle = -Math.PI / 2
  shoot(match, 9)
  assert.equal(match.result, 'cueScratch')
  assert.equal(match.hand, 'any')
  assert.equal(match.aim.elevation, 0)
  assert.equal(match.cue.height, 0)
  assert.ok(canPlace(match.balls, 0, match.cue))
})

test('the three-foul rule is per player and rack, including timeouts but not an intervening legal shot', () => {
  const match = breakAt(2.5)
  assert.deepEqual(match.foulRun, [1, 0])
  for (let i = 0; i < 3; i++) assert.ok(match.elapse(31))
  assert.deepEqual(match.foulRun, [2, 2])
  assert.equal(match.winner, null)

  lineUpNine(match)
  match.balls[3] = ball(3, 0.23, 0)
  match.balls[9] = ball(9, 0, -headSpot)
  shoot(match, 2.8)
  assert.equal(match.result, 'ninePot')
  assert.equal(match.turn, 0)
  assert.equal(lowestBall(match.balls), 9)
  assert.deepEqual(match.foulRun, [0, 2])
  assert.ok(match.elapse(31))
  assert.equal(match.turn, 1)
  shoot(match, 0.15)
  assert.equal(match.result, 'threeFouls')
  assert.equal(match.winner, 0)
  assert.deepEqual(match.score, [1, 0])
  match.nextRack()
  assert.deepEqual(match.foulRun, [0, 0])
  assert.equal(match.stats[1].fouls, 3)
})
