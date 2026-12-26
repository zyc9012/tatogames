import assert from 'node:assert/strict'
import { test } from 'node:test'

import { crouch, stance } from '../src/simulation/attacks.ts'
import { hoopX } from '../src/simulation/court.ts'
import { step } from '../src/simulation/match.ts'
import { idle, Player } from '../src/simulation/player.ts'
import { roster, type AttackId } from '../src/simulation/roster.ts'
import { give, place, practice, saw, shoot, shove, types } from './practice.ts'

// Two rivals on their feet around the person's player, with the ball out of the way.
function brawl(attack: AttackId, spots: readonly (readonly [number, number])[]) {
  const { match, me } = practice()
  match.holder = null
  Object.assign(match.ball, { x: 9, z: 5 })
  place(me, 0, 0)
  const rivals = match.rivals(me)
  spots.forEach(([x, z], i) => place(rivals[i]!, x, z, -Math.PI / 2))
  Object.assign(me, { attack })
  me.begin('attack')
  me.t = 0.1
  return { match, me, rivals }
}

test('the attack button follows what the player is doing', () => {
  const { match, me } = practice()
  match.holder = null
  Object.assign(match.ball, { x: 9, z: 5 })

  for (const [how, name] of [['stand', 'swat'], ['run', 'slide'], ['air', 'kick'], ['rise', 'spring']] as const) {
    place(me, 0, 0)
    me.crouch = how === 'rise' ? crouch : 0
    if (how === 'run') Object.assign(me, { running: true, vx: me.topSpeed })
    if (how === 'air') {
      match.advance(step, shoot)
      match.advance(0.2)
    }
    assert.equal(stance(me), how)
    match.advance(step, { ...shove, x: how === 'run' ? 1 : 0, run: how === 'run' })
    assert.equal(me.action, 'attack', how)
    assert.equal(me.attack, name)
    match.advance(1.5)
    assert.equal(me.action, 'free', how)
  }
})

test('a sweep trips everyone around it, a shove takes one, and jumping clears a low move', () => {
  const around = [[0.8, 0.1], [-0.8, 0]] as const
  const swept = brawl('sweep', around)
  swept.match.advance(step)
  assert.deepEqual(swept.rivals.map(rival => rival.action), ['down', 'down'])

  const pushed = brawl('shove', [[0.8, 0.1], [0.85, -0.2]])
  pushed.match.advance(step)
  assert.equal(pushed.rivals.filter(rival => !rival.standing).length, 1)

  const hopped = brawl('sweep', around)
  Object.assign(hopped.rivals[0]!, { action: 'jump', y: 0.6, vy: 2 })
  hopped.match.advance(step)
  assert.deepEqual(hopped.rivals.map(rival => rival.action), ['jump', 'down'])
})

test('a dive that catches nobody leaves the diver on the floor', () => {
  for (const caught of [false, true]) {
    const { match, me } = brawl('dive', caught ? [[0.9, 0]] : [])
    // Long enough to cover the freeze that sells a hit.
    match.advance(0.45)
    assert.equal(me.action, caught ? 'free' : 'down')
  }
})

test('a second jump goes higher than one, only works once, and near the hoops becomes a higher dunk', () => {
  function apex(presses: number) {
    const { match, me } = practice()
    match.holder = null
    Object.assign(match.ball, { x: 9, z: 5 })
    place(me, 0, 0)
    let top = 0
    for (let i = 0; i < 5; i++) {
      match.advance(0.02, i < presses ? shoot : idle)
      for (let t = 0; t < me.apex * 0.8; t += 0.02) {
        match.advance(0.02)
        top = Math.max(top, me.y)
      }
    }
    return top
  }
  const [one, two, three] = [apex(1), apex(2), apex(3)]
  assert.ok(two > one + 0.5)
  assert.ok(Math.abs(three - two) < 0.01)

  // A running dunk stops at the middle board. Going up a second time reaches the top one.
  const { match, me } = practice({ home: 'deep' }, 0, true)
  give(match, me, hoopX - 2.6, 0)
  match.advance(me.apex * 0.9, shoot)
  match.advance(step, { ...shoot, shove: true })
  assert.equal(me.action, 'dunk')
  match.advance(3)
  assert.equal(match.score[0], 4)
  assert.ok(saw(match, 'dunk'))
})

test('a stomp rocks whoever stands where it lands', () => {
  const { match, me } = practice({}, 1)
  match.holder = null
  Object.assign(match.ball, { x: 9, z: 5 })
  place(me, 0, 0)
  const rival = match.rivals(me)[0]!

  match.advance(0.3, shoot)
  match.advance(step, shove)
  assert.equal(me.attack, 'stomp')
  place(rival, me.x + 1, me.z, -Math.PI / 2)
  match.advance(0.3)
  const cues = types(match)
  assert.ok(cues.includes('stomp') && cues.includes('hit'))
  assert.equal(rival.standing, false)
})

test('grit gets a player back on their feet sooner', () => {
  const [soft, tough] = [1, 5].map(grit => {
    const player = new Player(0, 0, { ...roster.juno, grit })
    player.begin('down')
    return player.length
  })
  assert.ok(tough! < soft! * 0.8)
})
