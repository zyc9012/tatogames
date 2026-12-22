import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Match, type MatchOptions } from '../src/gameplay/match.ts'
import { ball, canPlace, minimumTop, Simulation } from '../src/simulation/physics.ts'
import { Practice } from '../src/gameplay/practice.ts'
import { ShotLog } from '../src/rules/shared.ts'
import { snookered, SnookerFrame } from '../src/rules/snooker.ts'
import { colours, redsLeft, snookerRack, spotColours, spots } from '../src/rules/snooker-balls.ts'
import { baulk, dRadius, inD, snookerTable as table } from '../src/simulation/table.ts'

const options: MatchOptions = { discipline: 'snooker', names: ['A', 'B'], opener: 0, raceTo: 3, seconds: 30 }
const silent = () => {}

function shoot(game: Match | Practice, speed: number) {
  game.strike(speed)
  game.advance(20, silent)
  assert.ok(!game.rolling)
}

function leaveOnly(ids: number[]) {
  const balls = snookerRack()
  for (const b of balls.slice(1)) {
    if (!ids.includes(b.id)) {
      b.pocket = 0
      b.fall = 1
    }
  }
  return balls
}

function lineUp(game: Match, id: number) {
  // Move the blue clear of the straight side-pocket drill until it is on.
  if (game.balls[19]!.pocket === null) game.balls[19]!.z = 0.52
  game.balls[0] = ball(0, -0.32, 0)
  game.balls[id] = ball(id, 0.17, 0)
  game.aim.angle = Math.PI / 2
}

test('full-size snooker uses its own pockets, rail clearance, red triangle and D', () => {
  const game = new Match(options)
  assert.equal(game.balls.length, 22)
  assert.equal(redsLeft(game.balls), 15)
  assert.equal(game.automaticCall, null)
  assert.ok(game.balls.every(b => canPlace(game.balls, b.id, b, table)))
  assert.ok(game.balls[1]!.z < spots[20].z - 2 * table.radius)
  assert.ok(inD(game.cue))
  assert.ok(game.place(0, { x: 0, z: baulk + dRadius }))
  assert.ok(!game.place(0, { x: 0.1, z: baulk - 0.001 }))
  assert.ok(!game.place(0, { x: dRadius, z: baulk + 0.12 }))
  assert.ok(!game.place(1, { x: 0, z: baulk + 0.15 }))
  assert.ok(minimumTop({ x: table.halfWidth - table.radius, z: 0.5 }, -Math.PI / 2, 0, table) > 0)

  for (const [index, pocket] of table.pockets.entries()) {
    const sim = new Simulation([ball(0, 0, 0)], table)
    sim.strike({ angle: Math.atan2(pocket.x, -pocket.z), side: 0, top: 0, speed: 3.6 })
    sim.advance(12, silent)
    assert.equal(sim.balls[0]!.pocket, index)
  }
})

test('the last red still earns a colour before the six-ball clearance and a 147 break', () => {
  const game = new Match(options)
  const frame = game.frame!
  assert.equal(frame.remaining(game.balls), 147)
  for (let id = 1; id <= 15; id++) {
    lineUp(game, id)
    shoot(game, 2.5)
    assert.equal(frame.on, 'colour')
    assert.equal(frame.remaining(game.balls), (15 - id) * 8 + 34)
    lineUp(game, 21)
    assert.equal(frame.target(game.balls, game.shotAim()), 21)
    shoot(game, 2.5)
    assert.equal(game.balls[21]!.pocket, null)
    assert.equal(game.balls[21]!.z, spots[21].z)
    assert.equal(frame.run, id * 8)
  }

  assert.equal(frame.remaining(game.balls), 27)
  for (const id of colours) {
    assert.equal(frame.on, id)
    lineUp(game, id)
    shoot(game, 2.5)
    assert.equal(game.balls[id]!.pocket, 4)
  }
  assert.equal(game.winner, 0)
  assert.deepEqual(frame.points, [147, 0])
  assert.equal(game.stats[0].high, 147)
  assert.equal(frame.remaining(game.balls), 0)
  game.nextRack()
  assert.equal(game.turn, 1)
  assert.equal(game.hand, 'd')
  assert.equal(game.stats[0].high, 147)
  assert.deepEqual(game.frame!.points, [0, 0])
})

test('multiple reds score together; a wrong colour incurs only the highest foul and returns to its spot', () => {
  const frame = new SnookerFrame()
  const balls = snookerRack()
  const before = structuredClone(balls)
  const log = new ShotLog()
  log.first = 2
  for (const id of [2, 3]) {
    balls[id]!.pocket = 4
    log.pockets.set(id, 4)
  }
  frame.settle(0, before, balls, log, false)
  assert.equal(frame.run, 2)
  assert.equal(frame.on, 'colour')

  frame.nomination = 19
  const next = structuredClone(balls)
  const foul = new ShotLog()
  foul.first = 19
  for (const id of [4, 19, 21]) {
    balls[id]!.pocket = 1
    foul.pockets.set(id, 1)
  }
  const outcome = frame.settle(0, next, balls, foul, false)
  assert.equal(outcome.result, 'wrongPot')
  assert.deepEqual(frame.points, [2, 7])
  assert.equal(frame.run, 0)
  assert.equal(frame.on, 'red')
  assert.equal(redsLeft(balls), 12)
  assert.ok(colours.every(id => balls[id]!.pocket === null))
})

test('blocked colours take the highest available spot first or the nearest space towards black', () => {
  const balls = leaveOnly([1, 2, 3, 4, 5, 6])
  balls[1] = ball(1, spots[16].x, spots[16].z)
  balls[2] = ball(2, spots[17].x, spots[17].z)
  spotColours(balls, [16, 17])
  assert.equal(balls[17]!.z, spots[21].z)
  assert.equal(balls[16]!.z, spots[20].z)

  const full = leaveOnly([1, 2, 3, 4, 5, 6])
  for (const [i, id] of colours.entries()) full[i + 1] = ball(i + 1, spots[id].x, spots[id].z)
  spotColours(full, [21, 19])
  for (const id of [21, 19] as const) {
    assert.ok(full[id]!.z < spots[id].z - table.radius * 2)
    assert.ok(canPlace(full, id, full[id]!, table))
  }
})

test('a foul can leave a free ball, which scores as a red and returns to its own spot', () => {
  const game = new Match(options)
  game.hand = null
  game.simulation.balls = leaveOnly([1, 19, 21])
  game.balls[0] = ball(0, -0.32, 0)
  game.balls[1] = ball(1, 0.4, 0.08)
  game.aim.angle = Math.PI / 2
  assert.ok(snookered(game.balls, 'red'))
  assert.ok(!snookered(game.balls, 'red', true))
  shoot(game, 0.1)
  assert.equal(game.frame!.freeBall, true)
  game.choose('accept')
  assert.ok(!game.nominateColour(1))
  assert.ok(game.nominateColour(19))
  shoot(game, 2.5)
  assert.deepEqual(game.frame!.points, [0, 5])
  assert.equal(game.frame!.on, 'colour')
  assert.equal(game.balls[19]!.pocket, null)
  assert.equal(game.frame!.freeBall, false)
})

test('a free colour during clearance scores the value on without skipping the actual colour', () => {
  const frame = new SnookerFrame()
  frame.on = 16
  frame.freeBall = true
  frame.nomination = 21
  const balls = leaveOnly([...colours])
  const before = structuredClone(balls)
  const log = new ShotLog()
  log.first = 21
  log.pockets.set(21, 1)
  balls[21]!.pocket = 1
  frame.settle(0, before, balls, log, false)
  assert.equal(frame.on, 16)
  assert.deepEqual(frame.points, [2, 0])
  assert.equal(balls[21]!.pocket, null)
})

test('legal safeties need no cushion, while a scratch gives only D placement and a replay choice', () => {
  const game = new Match(options)
  game.hand = null
  lineUp(game, 1)
  shoot(game, 0.65)
  assert.equal(game.result, 'noPot')
  assert.equal(game.turn, 1)
  assert.equal(game.hand, null)
  assert.equal(game.decision, false)
  game.balls[0] = ball(0, 0.6, 0)
  shoot(game, 2)
  assert.equal(game.result, 'cueScratch')
  assert.deepEqual(game.frame!.points, [4, 0])
  assert.ok(inD(game.cue))
  game.choose('passBack')
  assert.equal(game.turn, 1)
  assert.equal(game.hand, 'd')
  assert.equal(game.frame!.freeBall, false)
})

test('players may replace a missed shot without undoing points, with a warning before loss', () => {
  const game = new Match(options)
  const initial = structuredClone(game.balls)
  for (let i = 1; i <= 2; i++) {
    shoot(game, 0.6)
    assert.equal(game.result, 'noContact')
    assert.equal(game.canStrike, false)
    assert.equal(game.elapse(60), false)
    game.choose('replace')
    assert.equal(game.turn, 0)
    assert.deepEqual(game.balls, initial)
    assert.equal(game.frame!.points[1], 4 * i)
    assert.equal(game.frame!.misses, i)
  }
  shoot(game, 0.6)
  assert.equal(game.result, 'missLoss')
  assert.equal(game.winner, 1)
  assert.deepEqual(game.score, [0, 1])
})

test('a tied final black is respotted for a toss, and the next score or foul decides', () => {
  for (const foul of [false, true]) {
    const game = new Match(options)
    game.simulation.balls = leaveOnly([21])
    game.frame!.on = 21
    game.frame!.points = [43, 50]
    lineUp(game, 21)
    shoot(game, 2.5)
    assert.deepEqual(game.frame!.points, [50, 50])
    assert.equal(game.result, 'blackTie')
    assert.equal(game.winner, null)
    assert.equal(game.balls[21]!.z, spots[21].z)
    assert.ok(inD(game.cue))
    const toss = game.turn
    game.choose('passBack')
    assert.notEqual(game.turn, toss)
    assert.equal(game.hand, 'd')
    if (foul) game.elapse(31)
    else {
      lineUp(game, 21)
      shoot(game, 2.5)
    }
    assert.equal(game.winner, foul ? toss : 1 - toss)
    assert.equal(game.frame!.points[game.winner!], 57)
  }
})

test('practice supports an independent 22-ball layout, straight drill and lossless retry', () => {
  const game = new Practice('snooker')
  assert.ok(game.place(21, { x: 0.73, z: 1.62 }))
  game.straight()
  const before = structuredClone(game.balls)
  shoot(game, 2.5)
  assert.equal(game.result, 'clear')
  game.undo()
  assert.equal(game.table, table)
  assert.deepEqual(game.balls, before)
})
