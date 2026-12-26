import assert from 'node:assert/strict'
import { test } from 'node:test'

import { halfLength, hoopX } from '../src/simulation/court.ts'
import { Match, step } from '../src/simulation/match.ts'
import { idle, type Input, type Player } from '../src/simulation/player.ts'
import { Prop, type PropKind } from '../src/simulation/props.ts'
import { give, place, practice, shoot, shove, types } from './practice.ts'

const pass: Input = { ...idle, pass: true }

// A quiet court with one thing lying on it, and everyone else out of the way.
function lay(kind: PropKind, x: number, z: number, index: 0 | 1 = 0) {
  const setup = practice({}, index, true)
  const prop = new Prop(kind)
  Object.assign(prop, { state: 'lying', x, z })
  setup.match.props.list.push(prop)
  setup.match.holder = null
  Object.assign(setup.match.ball, { x: 0, y: 0.17, z: 5.5, vx: 0, vy: 0, vz: 0 })
  return { ...setup, prop }
}

// Puts somebody on their feet and keeps them there.
function post(player: Player, x: number, z: number) {
  place(player, x, z, -Math.PI / 2)
  player.begin('attack')
  player.t = -20
}

test('the crowd throws in what its court is known for, one of each at most, and takes it back in the end', () => {
  const match = new Match({ court: 'library', seed: 4, human: false, seconds: 600 })
  const seen = new Set<PropKind>()
  const counts: number[] = []
  for (let t = 0; t < 240; t++) {
    match.advance(0.5)
    for (const cue of match.drain()) if (cue.type === 'incoming') seen.add(cue.prop!)
    counts.push(match.props.list.length)
    assert.equal(new Set(match.props.list.map(prop => prop.kind)).size, match.props.list.length)
  }
  assert.deepEqual([...seen].sort(), ['airbed', 'trolley'])
  assert.ok(Math.max(...counts) === 2 && counts.indexOf(1) >= 14)

  const { match: quiet, prop } = lay('ring', 5, 4)
  prop.left = 0.1
  quiet.advance(0.2)
  assert.equal(quiet.props.list.length, 0)
})

test('a swim ring knocks the ball loose and pins the arms until enough struggling shakes it off', () => {
  const { match, me, rival, prop } = lay('ring', 0.4, 0)
  place(me, 0, 0)
  match.advance(step, pass)
  assert.equal(me.prop, prop)

  give(match, rival, 3, 0)
  place(me, 0, 0)
  match.advance(0.4, shoot)
  assert.equal(rival.ring, prop)
  assert.equal(me.prop, null)
  assert.notEqual(match.holder, rival)

  // The person's own player, caught: no fighting or catching, but five presses soon free them.
  const { match: own, me: caught } = lay('ring', 0, 0)
  const ring = own.props.list[0]!
  place(caught, 0, 0)
  Object.assign(caught, { ring })
  Object.assign(ring, { state: 'worn', owner: caught, left: 5 })
  Object.assign(own.ball, { x: 0.2, y: 0.5, z: 0 })
  own.advance(0.1, shove)
  assert.equal(caught.action, 'free')
  assert.equal(own.holder, null)
  for (let i = 0; i < 5; i++) {
    own.advance(0.05)
    own.advance(0.05, pass)
  }
  // Under a second, where doing nothing would take five.
  own.advance(0.2)
  assert.equal(caught.ring, null)
  assert.ok(types(own).includes('freed'))
})

test('a parasol shuts a hoop the rivals score in until the ball has hit it twice', () => {
  let stuck = 0
  for (let seed = 1; seed <= 10; seed++) {
    const { match, me } = practice({ seed }, 0, true)
    match.holder = null
    Object.assign(match.ball, { x: 0, y: 0.17, z: 5.5 })
    const prop = new Prop('parasol')
    match.props.list.push(prop)
    place(me, -hoopX + 2.6, 0, -Math.PI / 2)
    Object.assign(prop, { state: 'held', owner: me })
    me.prop = prop

    match.advance(me.apex, shoot)
    match.advance(1.2)
    const lowest = match.stack(1)[0]!
    if (!lowest.shut) continue
    stuck++
    assert.equal(lowest.plug, prop)
    assert.notEqual(match.target(1, false), lowest)

    for (const hits of [1, 2]) {
      Object.assign(match.ball, { x: -hoopX, y: lowest.y + 0.5, z: 0, vx: 0, vy: 0, vz: 0 })
      match.ball.release('loose')
      match.advance(0.4)
      assert.equal(match.score[1], 0)
      assert.equal(lowest.shut, hits < 2)
    }
    assert.ok(types(match).includes('popped'))
  }
  assert.ok(stuck >= 7, `${stuck} of 10 stuck`)
})

test('an air bed flattens whoever it hits, and throws up anyone who jumps from it until it bursts', () => {
  const { match, me, rival } = lay('airbed', 0.5, 0)
  place(me, 0, 0)
  match.advance(step, pass)
  post(rival, 3, 0)
  match.advance(0.4, shoot)
  assert.equal(rival.action, 'down')

  const { match: other, me: jumper, prop } = lay('airbed', 2, 0)
  let bounces = 0
  while (other.props.list.includes(prop)) {
    place(jumper, 2, 0)
    other.advance(step, shoot)
    assert.ok(jumper.soaring)
    other.advance(0.3)
    assert.ok(jumper.y > 2)
    bounces++
  }
  assert.equal(bounces, 4)
  place(jumper, 2, 0)
  other.advance(step, shoot)
  assert.equal(jumper.soaring, false)
})

test('a trolley outruns anyone, bowls rivals over and keeps the ball, but throws its rider off at a wall', () => {
  const { match, me, rival, prop } = lay('trolley', -5.6, 0)
  place(me, -6, 0)
  match.advance(step, pass)
  assert.equal(me.ride, prop)
  assert.equal(prop.owner, me)

  match.holder = match.last = me
  post(rival, 0, 0)
  const right = { ...idle, x: 1 }
  match.advance(0.9, right)
  assert.ok(me.vx > me.topSpeed)
  match.advance(0.4, right)
  assert.ok(types(match).includes('hit') && rival.action === 'down')
  assert.equal(match.holder, me)

  Object.assign(me, { z: 3, vx: 8 })
  match.advance(1.2, right)
  const cues = types(match)
  assert.ok(cues.includes('crash'))
  assert.equal(me.ride, null)
  assert.equal(match.holder, me)
  assert.ok(Math.abs(prop.x) < halfLength)
})
