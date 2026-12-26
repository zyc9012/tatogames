import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Match, step, type Setup } from '../src/simulation/match.ts'
import { idle, type Input } from '../src/simulation/player.ts'
import { give, place, sideline } from './practice.ts'

const right: Input = { ...idle, x: 1 }
const left: Input = { ...idle, x: -1 }
const pass: Input = { ...idle, pass: true }
const shoot: Input = { ...idle, shoot: true }
const shove: Input = { ...idle, shove: true }

// A match past the tip-off for these people, with everybody else out of the way.
function couch(people: readonly number[], setup: Setup = {}) {
  const match = new Match({ people, seed: 3, halves: 1, props: false, ...setup })
  match.advance(3 + step)
  match.players.forEach((player, i) => {
    if (people.includes(i)) place(player, 0, i * 1.4 - 2)
    else sideline(player)
  })
  Object.assign(match.ball, { x: 9, y: 0.17, z: 5, vx: 0, vy: 0, vz: 0 })
  return match
}

test('each person steers their own player and nobody else’s, whoever has the ball', () => {
  const match = couch([2, 1])
  const [first, second] = [match.players[2]!, match.players[1]!]
  for (const holder of [first, second]) {
    place(first, 0, -2)
    place(second, 0, 2)
    match.holder = match.last = holder
    match.advance(0.4, right, left)
    assert.ok(first.x > 0.8 && second.x < -0.8, `${first.x} and ${second.x}`)
  }
  assert.deepEqual(match.people, [2, 1])

  match.holder = null
  place(first, 0, -2)
  place(second, 0, 2)
  match.advance(step * 2, idle, shoot)
  assert.deepEqual([first.action, second.action], ['free', 'jump'])
})

test('a press shorter than one step still counts, for the person who made it', () => {
  const match = couch([0, 2])
  match.advance(0, shoot, idle)
  match.advance(0, idle, idle)
  match.advance(step, idle, idle)
  assert.deepEqual([match.players[0]!.action, match.players[2]!.action], ['jump', 'free'])
})

test('calls and orders only reach the teammate on the same side', () => {
  const match = couch([0, 2])
  match.advance(step, idle, pass)
  assert.deepEqual([match.calling(0), match.calling(1)], [false, true])

  // Everyone the computer plays helps out at the same level when both sides have a person.
  const [helper, rival] = [match.players[1]!, match.players[3]!]
  assert.equal(rival.pace, helper.pace)
  assert.ok(new Match({ people: [0], level: 'chill' }).players[3]!.pace < 1)
})

test('two people share a team-up: the one underneath walks, and either can press the buttons', () => {
  for (const thrower of [0, 1]) {
    const match = couch([0, 1])
    const [juno, bram] = match.players
    place(juno!, 3, 0)
    place(bram!, 3, 0.8)
    give(match, juno!, 3, 0)
    match.advance(step, idle, pass)
    assert.equal(juno!.below, bram)

    match.advance(0.4, left, right)
    assert.ok(bram!.x > 3.5)
    match.advance(step, ...(thrower ? [idle, shove] : [shove, idle]))
    assert.equal(juno!.action, 'dunk')
  }
})

test('with four people, nothing moves unless somebody presses something', () => {
  const match = couch([0, 1, 2, 3])
  const spots = match.players.map(({ x, z }) => [x, z])
  match.advance(2)
  assert.deepEqual(match.players.map(({ x, z }) => [x, z]), spots)
})
