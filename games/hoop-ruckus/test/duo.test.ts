import assert from 'node:assert/strict'
import { test } from 'node:test'

import { hoopX } from '../src/simulation/court.ts'
import { step } from '../src/simulation/match.ts'
import { idle, type Input } from '../src/simulation/player.ts'
import { give, place, practice, shoot, shove, types } from './practice.ts'

const pass: Input = { ...idle, pass: true }

// The person's player and their teammate side by side, with the ball lying far away.
function side(index: 0 | 1, x = 0) {
  const setup = practice({ seed: 5 }, index, true)
  const { match, me } = setup
  const mate = match.mate(me)
  match.holder = null
  Object.assign(match.ball, { x: -x, y: 0.17, z: 5.5, vx: 0, vy: 0, vz: 0 })
  place(me, x, 0)
  place(mate, x, 0.8)
  return { ...setup, mate }
}

test('the stronger teammate goes underneath, the ball goes up, and the person steers whichever half they are', () => {
  for (const index of [0, 1] as const) {
    const { match, me, mate } = side(index)
    match.holder = match.last = mate
    match.advance(step, pass)

    const [juno, bram] = match.players
    assert.equal(juno!.below, bram)
    assert.equal(bram!.above, juno)
    assert.equal(match.holder, juno)

    match.advance(1, { ...idle, x: 1 })
    assert.ok(bram!.x > 2, `index ${index} moved to ${bram!.x}`)
    assert.ok(Math.abs(juno!.x - bram!.x) < 1e-6 && juno!.y > 1.5)

    match.advance(step, pass)
    assert.equal(juno!.below, null)
    assert.equal(bram!.above, null)
    // Once she has landed, a computer-controlled Juno may jump again at once.
    let landed = false
    for (let i = 0; i < 120 && !landed; i++) {
      match.advance(step)
      landed = juno!.y === 0
    }
    assert.ok(landed && match.holder === juno)
    assert.equal(match.people[0], me.index)
  }
})

test('nobody can team up from too far away or with their hands full', () => {
  for (const problem of ['far', 'hoop', 'down'] as const) {
    const { match, me, mate } = side(0)
    if (problem === 'far') mate.x += 2
    if (problem === 'hoop') Object.assign(mate, { hoop: match.hoops[0]! })
    if (problem === 'down') mate.begin('down')
    match.advance(step, pass)
    assert.equal(me.below, null, problem)
  }
})

test('flinging with the ball ends in a dunk on the top hoop, with an assist for the thrower', () => {
  const { match, me, mate } = side(0, 4)
  give(match, mate, 4, 0.8)
  match.advance(step, pass)
  match.advance(0.2)
  match.advance(step, shove)
  assert.equal(me.action, 'dunk')
  assert.equal(mate.above, null)

  match.advance(3)
  assert.equal(match.score[0], 4)
  assert.equal(me.stats.dunks, 1)
  assert.equal(mate.stats.assists, 1)
})

test('flinging without the ball leaves the one on top hanging from the other ladder’s top hoop', () => {
  const { match, me } = side(0, -5)
  const top = match.stack(1).at(-1)!
  match.advance(step, pass)
  match.advance(0.1)
  match.advance(step, shove)
  match.advance(1.05)
  assert.equal(me.action, 'grab')
  assert.equal(me.grip, top)

  match.advance(1.6, pass)
  assert.equal(me.hoop, top)
  assert.equal(match.stack(1).length, 2)
})

test('one shove at whoever is underneath brings both down and frees the ball', () => {
  const { match, me, mate, rival } = side(0)
  give(match, mate, 0, 0.8)
  match.advance(step, pass)
  assert.equal(match.holder, me)

  place(rival, 0.8, 0.8, -Math.PI / 2)
  rival.attack = 'shove'
  rival.begin('attack')
  rival.t = 0.1
  match.advance(step * 2)
  assert.deepEqual([me.action, mate.standing, match.holder], ['down', false, null])
  assert.ok(me.below === null && mate.above === null)
})

test('a shot from the shoulders clears a defender whose jump stops one from the floor', () => {
  const blocked = (up: boolean) => {
    let count = 0
    for (let seed = 1; seed <= 30; seed++) {
      const { match, me } = practice({ seed }, 0, true)
      const [tall] = match.rivals(me)
      give(match, me, hoopX - 5, 0)
      if (up) {
        place(match.mate(me), me.x, 0.8)
        // The pass button would pass, so step up directly.
        match.holder = match.last = match.mate(me)
        match.advance(step, pass)
      }
      place(tall!, me.x + 0.6, me.z, -Math.PI / 2)
      match.advance(step, shoot)
      tall!.jump('jump')
      match.advance(me.apex - 0.02, shoot)
      match.advance(0.4)
      if (types(match).includes('block')) count++
    }
    return count
  }
  assert.ok(blocked(false) >= 8)
  assert.equal(blocked(true), 0)
})
