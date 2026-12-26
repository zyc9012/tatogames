import assert from 'node:assert/strict'
import { test } from 'node:test'

import { hoopX } from '../src/simulation/court.ts'
import type { GearId } from '../src/simulation/gear.ts'
import { Match, step, type Setup } from '../src/simulation/match.ts'
import { idle, type Input } from '../src/simulation/player.ts'
import { offered } from '../src/simulation/shooting.ts'
import { give, place, practice, saw, shoot, types } from './practice.ts'

const pass: Input = { ...idle, pass: true }

// The same scene twice: without a piece of gear and with it.
function compare<T>(id: GearId, scene: (setup: ReturnType<typeof practice>) => T, setup: Setup = {}, index: 0 | 1 = 0) {
  return [[], [id]].map(worn => scene(practice({ ...setup, gear: [worn, worn] }, index))) as [T, T]
}

test('a kite adds one more jump in the air', () => {
  assert.deepEqual(compare('kite', ({ match, me }) => {
    match.holder = null
    match.ball.x = 9
    let hops = 0
    match.advance(step, shoot)
    for (let i = 0; i < 4; i++) {
      match.advance(0.1)
      match.advance(step, shoot)
      hops += types(match).filter(type => type === 'hop').length
    }
    assert.ok(me.y > 0)
    return hops
  }), [1, 2])
})

test('mitts catch a loose ball that bare hands miss', () => {
  assert.deepEqual(compare('mitts', ({ match, me }) => {
    match.holder = null
    Object.assign(match.ball, { x: me.x + 0.75, y: 0.17, z: me.z, vx: 0, vy: 0, vz: 0 })
    match.ball.release('loose')
    match.advance(0.5)
    return match.holder === me
  }), [false, true])
})

test('landing in diving boots rocks a rival close by, who keeps the ball', () => {
  assert.deepEqual(compare('boots', ({ match, me, rival }) => {
    give(match, rival, 1.1, 0)
    rival.begin('attack')
    rival.t = -20
    match.advance(step, shoot)
    match.advance(me.apex * 2 + 0.05)
    assert.equal(match.holder, rival)
    return rival.action === 'stagger'
  }), [false, true])
})

test('lucky socks ready a skill after two steps', () => {
  assert.deepEqual(compare('socks', ({ match, me }) => {
    place(me, 1, 0)
    Object.assign(me, { running: true, runUp: 2.6 })
    return offered(match, me)
  }), ['shoot', 'skill'])
})

test('toffee fingers keep the ball through a follow-up hit, but not through a fall', () => {
  const hit = (action: 'stagger' | 'free', attack: 'swat' | 'slide') => compare('toffee', ({ match, me, rival }) => {
    me.begin(action)
    place(rival, me.x + 0.8, me.z, -Math.PI / 2)
    rival.attack = attack
    rival.begin('attack')
    rival.t = 0.1
    match.advance(step * 2)
    return match.holder === me
  })
  assert.deepEqual(hit('stagger', 'swat'), [false, true])
  assert.deepEqual(hit('free', 'slide'), [false, false])
})

test('a wrench pulls a hoop off in half the time', () => {
  const [bare, tool] = compare('wrench', ({ match, me }) => {
    match.holder = null
    match.ball.x = 5
    place(me, -hoopX + 0.4, 0)
    let seconds = 0
    while (!me.hoop && seconds < 5) {
      match.advance(step, pass)
      seconds += step
    }
    return seconds
  })
  assert.ok(tool < bare * 0.72 && tool > 0.4, `${bare} then ${tool}`)
})

test('a stopwatch forgives a release that is a little late', () => {
  assert.deepEqual(compare('watch', ({ match, me }) => {
    place(me, 5, 0)
    match.advance(step, shoot)
    match.advance(me.peak + 0.06, shoot)
    match.advance(step * 2)
    return match.drain().find(cue => cue.type === 'shoot')!.power
  }), [0, 1])
})

test('a thermos halves the time spent on the floor', () => {
  const [cold, warm] = compare('thermos', ({ match, me }) => {
    match.floor(me, 0, 0)
    let seconds = 0
    while (me.action !== 'free') {
      match.advance(step)
      seconds += step
    }
    return seconds
  })
  assert.ok(warm < cold * 0.6, `${cold} then ${warm}`)
})

test('whoever hits an urchin vest stumbles', () => {
  assert.deepEqual(compare('urchin', ({ match, me, rival }) => {
    place(rival, me.x + 0.8, me.z, -Math.PI / 2)
    rival.attack = 'shove'
    rival.begin('attack')
    rival.t = 0.1
    match.advance(step * 2)
    assert.equal(me.action, 'stagger')
    return rival.action
  }), ['attack', 'stagger'])
})

test('opera glasses add a point from outside the arc only', () => {
  const score = (x: number) => compare('glasses', ({ match, me }) => {
    for (let seed = 0; seed < 60 && !match.score[0]; seed++) {
      give(match, me, x, 0)
      match.advance(step, shoot)
      match.advance(me.peak, shoot)
      match.advance(2.5)
    }
    return match.score[0]
  }, { seconds: 1e4 })
  assert.deepEqual(score(2.6), [3, 4])
  assert.deepEqual(score(5), [2, 2])
})

test('an old radio speeds up both teammates after a basket, for a while', () => {
  const { match, me } = practice({ gear: [['radio']], seconds: 1e4 })
  const mate = match.mate(me)
  const before = [me.topSpeed, mate.topSpeed]
  give(match, me, hoopX - 1.2, 0)
  me.running = true
  me.vx = me.topSpeed
  match.advance(step, shoot)
  match.advance(1.2)
  assert.ok(match.score[0] > 0 && saw(match, 'tune'))
  assert.ok(me.topSpeed > before[0]! && mate.topSpeed > before[1]!)
  match.advance(6)
  assert.deepEqual([me.topSpeed, mate.topSpeed], before)
})

test('the crowd throws things to whoever has a season ticket', () => {
  let near = 0
  for (let seed = 1; seed <= 12; seed++) {
    const { match, me } = practice({ seed, props: true, gear: [['ticket']] })
    place(me, -7, 0)
    for (let i = 0; i < 1500 && !match.props.list.length; i++) match.advance(step)
    const prop = match.props.list[0]!
    match.advance(1.3)
    if (me.distance(prop) < 2.4) near++
  }
  assert.ok(near >= 10, `${near} of 12 landed close`)
})

test('each twist changes the rule it names', () => {
  const twisted = (twist: Setup['twist'], setup: Setup = {}) => new Match({ twist, props: false, ...setup })
  assert.equal(twisted('brisk').clock, 60)
  assert.deepEqual(twisted('behind').score, [0, 6])

  const plain = twisted(null)
  const spring = twisted('spring')
  plain.players.forEach((player, i) => assert.ok(spring.players[i]!.jumpSpeed > player.jumpSpeed * 1.15))

  assert.deepEqual([plain, twisted('lofty')].map(match => match.stack(0).map(hoop => match.perk(hoop))), [[0, 0, 0], [0, 0, 2]])

  // One dunk leaves a hoop hanging by a thread, unless the screws are loose.
  const slam = (twist: Setup['twist']) => {
    const { match, me } = practice({ twist }, 1, true)
    give(match, me, hoopX - 0.9, 0)
    match.advance(step, shoot)
    assert.equal(me.action, 'dunk')
    match.advance(2)
    return match.stack(0).length
  }
  assert.deepEqual([slam(null), slam('loose')], [3, 2])

  // Hoops taken before half-time stay taken.
  for (const [twist, left] of [[null, 3], ['stay', 4]] as const) {
    const match = twisted(twist)
    match.stack(1).at(-1)!.hang({ side: 0, board: 0, slot: 1 })
    match.startSecondHalf()
    assert.equal(match.stack(0).length, left, String(twist))
  }

  const kinds = new Set<string>()
  const market = new Match({ twist: 'market', human: false, seconds: 200 })
  for (let i = 0; i < 180; i++) {
    market.advance(1)
    for (const cue of market.drain()) if (cue.type === 'incoming') kinds.add(cue.prop!)
  }
  assert.equal(kinds.size, 4)
})

test('a substitute puts on the same gear, and the results keep whoever went off', () => {
  const match = new Match({ pair: ['juno', 'gus'], gear: [['kite'], ['boots', 'watch']] })
  const [me, mate] = match.players
  assert.equal(mate!.traits.id, 'gus')
  mate!.stats.points = 5
  match.substitute(1, 'bram')

  const on = match.players[1]!
  assert.deepEqual([on.traits.id, on.gear, on.stats.points], ['bram', ['boots', 'watch'], 0])
  assert.equal(match.players[0], me)
  assert.deepEqual(match.bench, [mate])

  match.startSecondHalf()
  match.advance(20)
  assert.equal(match.mate(me!), on)
  assert.ok(![match.holder, match.last].includes(mate!))
})
