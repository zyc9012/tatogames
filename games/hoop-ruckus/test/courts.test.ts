import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Glasshouse } from '../src/maps/glasshouse/rules.ts'
import type { Library } from '../src/maps/library/rules.ts'
import { pendulum, type Loft } from '../src/maps/loft/rules.ts'
import type { Playhouse } from '../src/maps/playhouse/rules.ts'
import type { Pontoon } from '../src/maps/pontoon/rules.ts'
import type { Roof } from '../src/maps/roof/rules.ts'
import type { Roundhouse } from '../src/maps/roundhouse/rules.ts'
import { hoopX } from '../src/simulation/court.ts'
import { Match, step } from '../src/simulation/match.ts'
import { idle } from '../src/simulation/player.ts'
import { homes, teams, type CourtId, type TeamId } from '../src/simulation/roster.ts'
import { give, place, practice, shoot, shove, types } from './practice.ts'

const courts = [...new Set(Object.values(homes))]

// A practice match on one court, with the ball lying out of the way.
function visit(court: CourtId, index: 0 | 1 = 0) {
  const setup = practice({ court }, index, true)
  setup.match.holder = null
  Object.assign(setup.match.ball, { x: 0, y: 0.17, z: 5, vx: 0, vy: 0, vz: 0 })
  return setup
}

test('computer players finish lively matches on every court', () => {
  const ids = Object.keys(teams) as TeamId[]
  for (const court of courts) {
    for (let seed = 1; seed <= 3; seed++) {
      const home = ids.find(team => homes[team] === court)!
      const match = new Match({ court, home, away: ids[(ids.indexOf(home) + seed) % ids.length]!, seed, human: false })
      for (let t = 0; t < 900 && match.winner === null; t++) {
        match.advance(1)
        for (const { x, y, z } of [...match.players, match.ball]) {
          assert.ok([x, y, z].every(Number.isFinite) && Math.abs(x) <= 11 && Math.abs(z) <= 6, `${court}: something left the floor`)
        }
      }
      assert.notEqual(match.winner, null, `${court}, seed ${seed} never finished`)
      assert.ok(match.score[0] + match.score[1] >= 16, `${court}, seed ${seed}: only ${match.score}`)
    }
  }
})

test('the Pontoon leans towards the weight, and a loose ball rolls that way', () => {
  const { match } = visit('pontoon')
  for (const player of match.players) place(player, 7, player.index - 1.5)
  for (const player of match.players) player.begin('down')
  for (const player of match.players) player.t = -1e6
  match.advance(3)
  assert.ok((match.venue as Pontoon).lean > 0.5)
  assert.ok(match.ball.x > 1.5)
})

test('a stomp at one end of the Pontoon throws up only those at the other', () => {
  const { match, me, rival } = visit('pontoon', 1)
  const mate = match.mate(me)
  place(me, 7, 0)
  me.jump('jump')
  match.advance(0.25)
  place(mate, -7, 0)
  place(rival, 0, 0)
  Object.assign(me, { attack: 'stomp', vy: -11 })
  me.begin('attack')

  for (let t = 0; t < 0.3 && me.y > 0; t += step) match.advance(step)
  assert.ok(types(match).includes('seesaw'))
  assert.ok(mate.soaring && !rival.soaring && !me.soaring)
})

test('a gust on the roof is announced, then carries shots off line', () => {
  const { match } = visit('roof')
  const roof = match.venue as Roof
  Object.assign(roof, { state: 'calm', left: 0.01 })
  match.advance(0.1)
  assert.ok(types(match).includes('stir') && roof.force < 0.05)
  match.advance(1.4)
  assert.ok(types(match).includes('gust'))

  // The same throw, straight up the middle, with and without wind.
  const land = (force: number) => {
    roof.wind.x = 0
    roof.wind.z = force
    Object.assign(match.ball, { x: 0, y: 2, z: 0 })
    match.ball.launch({ x: 8, y: 2, z: 0 }, 1.4, 'shot')
    for (let t = 0; t < 1.4; t += step) match.ball.step(step, () => {}, [])
    return match.ball.z
  }
  assert.ok(Math.abs(land(0)) < 0.02)
  assert.ok(land(2.9) > 0.6)
})

test('a sheet stops a flat pass, but not one that goes over it', () => {
  for (const high of [false, true]) {
    const { match } = visit('roof')
    const roof = match.venue as Roof
    const sheet = roof.sheets[1]!
    Object.assign(roof, { clock: 0, left: 60 })
    match.advance(step)
    Object.assign(match.ball, { x: 1, y: high ? 2.9 : 1.2, z: sheet.z })
    match.ball.launch({ x: 6, y: high ? 3 : 1.2, z: sheet.z }, 0.45, 'pass')
    assert.equal(roof.screened({ x: 1, z: sheet.z }, { x: 6, z: sheet.z }), true)
    match.advance(0.42)
    assert.equal(types(match).includes('flap'), !high)
    assert.equal(match.ball.x > sheet.x, high)
  }
})

test('the turntable rings first, then carries whoever stands on it half way round', () => {
  const { match, me, rival } = visit('roundhouse')
  const shed = match.venue as Roundhouse
  for (const vent of shed.vents) vent.left = 99
  Object.assign(shed, { state: 'still', left: 0.01 })
  // Flat on their backs, so that only the table moves them.
  for (const [player, x] of [[me, 2], [rival, 6]] as const) {
    player.begin('down')
    Object.assign(player, { t: -1e6, x, z: 0 })
  }

  match.advance(1.3)
  assert.ok(types(match).includes('bell'))
  assert.ok(Math.hypot(me.x - 2, me.z) < 1e-6)

  match.advance(4.6)
  assert.ok(types(match).includes('turn'))
  assert.ok(Math.hypot(me.x + 2, me.z) < 0.05)
  assert.ok(Math.hypot(rival.x - 6, rival.z) < 1e-6)
})

test('a vent hisses before it throws people back, and anyone clear of it is safe', () => {
  const { match, me, rival } = visit('roundhouse')
  const shed = match.venue as Roundhouse
  const [vent, spare] = shed.vents
  spare!.left = 99
  Object.assign(vent!, { state: 'quiet', left: 0.01 })
  place(me, vent!.x + 0.5, vent!.z)
  place(rival, vent!.x + 3, vent!.z)
  rival.begin('down')
  rival.t = -1e6

  match.advance(0.8)
  assert.ok(types(match).includes('hiss') && me.standing)
  assert.ok(shed.danger(me) !== null && shed.danger(rival) === null)
  match.advance(0.4)
  assert.ok(types(match).includes('steam'))
  assert.equal(me.action, 'stagger')
})

test('vines close one hoop at each end, turn the ball away, and come off with a dunk', () => {
  const { match, me } = visit('glasshouse')
  const house = match.venue as Glasshouse
  Object.assign(house, { left: 0.01 })
  match.advance(3.4)
  const shut = match.hoops.filter(hoop => hoop.shut)
  assert.deepEqual(shut.map(hoop => hoop.perch!.side).sort(), [0, 1])

  // A ball dropped on a shut hoop bounces off without scoring, and starts to clear it.
  const mine = shut.find(hoop => hoop.perch!.side === 0)!
  Object.assign(house, { left: 60 })
  Object.assign(match.ball, { x: hoopX, y: mine.y + 0.4, z: 0, vx: 0, vy: 0, vz: 0 })
  match.ball.release('loose')
  match.advance(0.35)
  assert.equal(match.score[0], 0)
  assert.equal(mine.shut, false)

  // Shots look for an open hoop, and a dunk goes through whatever is there.
  const low = match.stack(0)[0]!
  low.vine = 1
  assert.notEqual(match.target(0, false), low)
  give(match, me, hoopX - 1, 0)
  match.advance(0.1, shoot)
  assert.equal(me.leap?.hoop, low)
  match.advance(1.5)
  assert.ok(match.score[0] >= 2 && low.vine === 0)
})

test('a lily pad throws up whoever jumps from it, then folds for a while', () => {
  const { match, me } = visit('glasshouse')
  const [pad] = (match.venue as Glasshouse).pads
  const peak = () => {
    place(me, pad!.x, pad!.z)
    match.advance(step, shoot)
    let top = 0
    for (let t = 0; t < 1.3; t += step) {
      match.advance(step)
      top = Math.max(top, me.y)
    }
    return top
  }
  const first = peak()
  const second = peak()
  assert.ok(first > 3 && second < 2.2)
  match.advance(5)
  assert.ok(peak() > 3)
})

test('too much noise puts the library lights out and stops whoever made it from fighting', () => {
  const { match, me, rival } = visit('library')
  const library = match.venue as Library
  library.noise = 0.95
  // The rival takes the hit, so the noise is ours.
  match.cue('hit', rival, 4)
  assert.equal(library.told, 0)
  assert.ok(types(match).includes('shush'))
  assert.equal(library.hushed(1), false)

  place(me, -6, 2)
  match.advance(step, shove)
  assert.equal(me.action, 'free')
  match.advance(0.5)
  assert.ok(library.murk > 0.8)

  match.advance(7.5)
  assert.ok(library.murk < 0.1)
  match.advance(step, shove)
  assert.equal(me.action, 'attack')
})

test('a tower of books stops a walker, and comes down when somebody runs into it', () => {
  for (const run of [false, true]) {
    const { match, me } = visit('library')
    const [pile] = (match.venue as Library).towers
    place(me, pile!.x - 2.5, pile!.z)
    match.advance(0.9, { ...idle, x: 1, run })
    assert.equal(types(match).includes('topple'), run)
    assert.equal(me.x > pile!.x - 0.4, run)
  }
})

test('a basket thrown from the spotlight is worth two more', () => {
  for (const lit of [false, true]) {
    let points = 0
    for (let seed = 1; seed <= 12 && !points; seed++) {
      const { match, me } = practice({ court: 'playhouse', seed, home: 'deep' }, 0, true)
      const light = { x: lit ? 5.5 : -5, z: 0 }
      const house = match.venue as Playhouse
      Object.assign(house.light, light)
      Object.assign(house, { aim: light, rest: 60, left: 60 })
      give(match, me, 5.5, 0)
      match.advance(me.apex, shoot)
      match.advance(2)
      points = match.score[0]
      if (points) assert.equal(types(match).includes('limelight'), lit)
    }
    assert.equal(points, lit ? 4 : 2)
  }
})

test('a trapdoor rattles, then throws whoever is on it up out of another one', () => {
  const { match, me, rival } = visit('playhouse')
  const house = match.venue as Playhouse
  Object.assign(house, { state: 'shut', left: 0.01 })
  match.advance(0.1)
  assert.ok(types(match).includes('rattle'))

  const from = house.doors[house.entry]!
  const to = house.doors[house.exit]!
  place(me, from.x, from.z)
  Object.assign(rival, { x: from.x + 2, z: from.z })
  match.advance(1)
  assert.equal(me.y, 0)
  match.advance(0.5)
  assert.ok(me.soaring && me.distance(to) < 0.5)
  assert.ok(!rival.soaring && Math.abs(rival.x - from.x - 2) < 1e-6)
})

test('the bell warns, then shakes everyone who has their feet on the floor', () => {
  const { match, me, rival } = visit('loft')
  place(me, -7, 3)
  place(rival, 7, 3)
  match.clock = 60.5
  match.advance(0.3)
  assert.ok(types(match).includes('chime'))
  rival.jump('jump')
  match.advance(0.25)
  assert.ok(types(match).includes('strike'))
  assert.equal(me.action, 'stagger')
  assert.ok(rival.standing && rival.y > 0.5)
})

test('the pendulum bowls over whoever is in its lane and leaves the rest alone', () => {
  const { match, me, rival } = visit('loft')
  // Just before the bottom of its swing, on the way to +x.
  Object.assign(match.venue as Loft, { clock: 1 })
  for (const [player, z] of [[me, pendulum.track], [rival, pendulum.track + 2]] as const) {
    place(player, 0.8, z)
    player.begin('attack')
    player.t = -5
  }
  match.advance(0.4)
  assert.ok(types(match).includes('hit'))
  assert.equal(me.action, 'down')
  assert.equal(rival.action, 'attack')
})
