import assert from 'node:assert/strict'
import { test } from 'node:test'

import { hoopX } from '../src/simulation/court.ts'
import { Match as Game } from '../src/simulation/match.ts'
import type { Hoop } from '../src/simulation/hoops.ts'
import type { Match } from '../src/simulation/match.ts'
import { idle, type Input, type Player } from '../src/simulation/player.ts'
import { give, place, practice, shoot, shove, types } from './practice.ts'

// Lets a shot fall straight down the middle of the stack from above the top board.
function drop(match: Match, by: Player, value: number) {
  match.holder = null
  match.last = by
  Object.assign(match.ball, { x: hoopX, y: 5.7, z: 0, vx: 0, vy: 0, vz: 0 })
  match.ball.release('shot')
  match.shot = { by, value, late: 0, skill: null }
}

test('the first hoop scores in full and each one below it adds a point, up to all six', () => {
  for (const [value, all, points] of [[2, false, 4], [3, false, 5], [2, true, 7]] as const) {
    const { match, me } = practice({}, 0, true)
    if (all) {
      for (const hoop of match.hoops) {
        if (hoop.perch!.side === 1) hoop.hang({ side: 0, board: hoop.perch!.board, slot: 1 })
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
  for (const [how, points] of [['walk', 2], ['run', 3], ['cannonball', 4]] as const) {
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
  assert.deepEqual(match.score, [4, 0])
  assert.equal(match.winner, 0)
})

test('shots slip under the upper hoops for the lowest one, unless up is held for the top', () => {
  for (const [up, points] of [[0, 2], [-1, 4]] as const) {
    const scores: number[] = []
    for (let seed = 1; seed <= 20; seed++) {
      const { match, me } = practice({ seed, home: 'deep' }, 0, true)
      // Close in, where a high arc would hit the hoop above.
      give(match, me, hoopX - 2.4, 0)
      match.advance(me.apex, { ...shoot, z: up })
      match.advance(2, { ...idle, z: up })
      if (match.score[0]) scores.push(match.score[0])
    }
    assert.ok(scores.length >= 14, `made ${scores.length} of 20`)
    assert.deepEqual(new Set(scores), new Set([points]))
  }
})

const pass: Input = { ...idle, pass: true }

// Lays a hoop on the floor at a spot, as if it had come off the other side's ladder.
function lay(hoop: Hoop, x: number, z: number) {
  hoop.release(0, 0, 0)
  Object.assign(hoop, { x, y: 0.06, z, age: 1 })
}

test('one dunk loosens a hoop and the next brings it down, but a crowded board lets go at once', () => {
  for (const crowded of [false, true]) {
    const { match, me } = practice({}, 0, true)
    if (crowded) match.hoops[5]!.hang({ side: 0, board: 0, slot: 1 })
    const before = match.stack(0).length

    give(match, me, hoopX - 1, 0)
    match.advance(0.08, shoot)
    match.advance(1.6)
    assert.equal(match.stack(0).length, crowded ? before - 1 : before)
    if (crowded) continue

    give(match, me, hoopX - 1, 0)
    match.advance(0.08, shoot)
    match.advance(1.6)
    assert.equal(match.stack(0).length, before - 1)
    assert.ok(types(match).includes('loose'))
    assert.ok(match.hoops.some(hoop => hoop.loose && hoop.y < 0.5))
  }
})

test('a rival hoop can be picked up, thrown onto the player’s own ladder and scored through', () => {
  const { match, me } = practice({}, 0, true)
  const prize = match.hoops[5]!
  match.holder = null
  lay(prize, hoopX - 2.4, 0.3)
  place(me, hoopX - 2.8, 0)

  match.advance(0.02, pass)
  assert.equal(me.hoop, prize)
  assert.equal(prize.carrier, me)
  match.advance(0.1)
  match.advance(me.apex, shoot)
  match.advance(1.5)
  assert.ok(types(match).includes('stolen'))
  assert.equal(match.stack(0).length, 4)
  assert.equal(match.stack(1).length, 2)

  match.claim = null
  drop(match, me, 2)
  match.advance(3)
  assert.equal(match.score[0], 5)
})

test('hanging on a rim pulls it off and climbing reaches the top board, unless a shove comes first', () => {
  for (const interrupted of [false, true]) {
    const { match, me, rival } = practice({}, 0, true)
    match.holder = null
    Object.assign(match.ball, { x: 8, z: 5 })
    place(me, -hoopX + 0.6, 0, -Math.PI / 2)

    // Up to the middle board, then climb once to the top.
    match.advance(0.6, pass)
    assert.equal(me.action, 'grab')
    assert.equal(me.grip!.perch!.board, 1)
    match.advance(0.05, { ...pass, shoot: true })
    assert.equal(me.grip!.perch!.board, 2)
    match.advance(0.4, pass)

    if (interrupted) {
      place(rival, me.x + 0.7, 0, -Math.PI / 2)
      rival.begin('attack')
      rival.t = 0.05
    }
    match.advance(1.4, pass)
    assert.equal(match.stack(1).length, interrupted ? 3 : 2)
    assert.equal(me.hoop !== null, !interrupted)
  }
})

test('a shove knocks a carried hoop out of someone’s hands', () => {
  const { match, me, rival } = practice({}, 0, true)
  match.holder = null
  Object.assign(match.ball, { x: 8, z: 5 })
  const hoop = match.hoops[0]!
  hoop.release(0, 0, 0)
  hoop.carrier = rival
  rival.hoop = hoop
  place(rival, 0, 0)
  place(me, -0.9, 0)

  match.advance(0.1, shove)
  assert.equal(rival.hoop, null)
  assert.ok(hoop.loose)
})

test('a side with no hoops left cannot score', () => {
  const { match, me } = practice({}, 0, true)
  match.stack(0).forEach((hoop, i) => hoop.hang({ side: 1, board: i, slot: 1 }))
  assert.equal(match.stack(1).length, 6)

  drop(match, me, 2)
  match.advance(3)
  assert.deepEqual(match.score, [0, 0])
})

test('a computer side swept of its hoops sends someone to win one back, even with the ball', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const match = new Game({ seed, human: false })
    match.advance(5)
    match.stack(1).forEach((hoop, i) => hoop.hang({ side: 0, board: i, slot: 1 }))
    give(match, match.players[2]!, 0, 0)

    let recovered = false
    for (let t = 0; t < 60 && !recovered; t += 0.5) {
      match.advance(0.5)
      recovered = match.stack(1).length > 0
    }
    assert.ok(recovered, `seed ${seed}`)
  }
})
