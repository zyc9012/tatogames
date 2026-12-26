import assert from 'node:assert/strict'
import { test } from 'node:test'

import { halfLength, halfWidth, hoopX } from '../src/simulation/court.ts'
import { Match, step, type CueType } from '../src/simulation/match.ts'
import { idle } from '../src/simulation/player.ts'
import { give, place, practice, saw, shoot, shove, types } from './practice.ts'

test('the same inputs give the same match at any display frequency', () => {
  function run(hz: number) {
    const match = new Match({ seed: 11 })
    for (let i = 0; i < 24 * hz; i++) {
      const second = Math.floor(i / hz)
      match.advance(1 / hz, {
        x: Math.sign(Math.sin(second)), z: Math.sign(Math.cos(second * 2)),
        run: second % 4 > 1, shoot: second % 5 === 3, pass: second % 7 === 5, shove: second % 3 === 1,
      })
    }

    const { x, y, z } = match.ball
    return [match.score, match.clock, x, y, z, match.players.map(p => [p.x, p.y, p.z, p.action, p.stats])]
  }

  const slow = run(30)
  assert.deepEqual(run(60), slow)
  assert.deepEqual(run(120), slow)
})

test('releasing at the top of the jump is what makes an open shot fall', () => {
  function made(late: number) {
    let count = 0
    for (let seed = 1; seed <= 60; seed++) {
      const { match, me } = practice({ seed })
      give(match, me, hoopX - 4, 0)
      match.advance(me.apex + late, shoot)
      match.advance(2)
      if (match.score[0] === 2) count++
    }
    return count / 60
  }

  const perfect = made(0)
  assert.ok(perfect > 0.85)
  assert.ok(made(-0.2) < perfect - 0.25)
  assert.ok(made(0.2) < perfect - 0.25)
})

test('a basket from beyond the arc is worth three', () => {
  let threes = 0
  for (let seed = 1; seed <= 10; seed++) {
    const { match, me } = practice({ seed })
    give(match, me, hoopX - 6.6, 0)
    match.advance(me.apex, shoot)
    match.advance(2)

    assert.ok(match.score[0] === 0 || match.score[0] === 3)
    assert.equal(me.stats.threes * 3, match.score[0])
    threes += me.stats.threes
  }
  assert.ok(threes >= 6)
})

test('running is faster than walking, takes longer to stop and carries a jump further', () => {
  function go(run: boolean) {
    const { match, me } = practice()
    match.holder = null
    Object.assign(match.ball, { x: 8, z: -5 })
    place(me, -8, 4)

    const ahead = { ...idle, x: 1, run }
    match.advance(0.6, ahead)
    const speed = me.vx
    let from = me.x
    match.advance(0.6)
    const skid = me.x - from

    match.advance(0.6, ahead)
    from = me.x
    match.advance(step, { ...ahead, shoot: true })
    assert.equal(me.action, 'jump')
    while (me.action === 'jump') match.advance(step)
    return { speed, skid, leap: me.x - from }
  }

  const walk = go(false)
  const run = go(true)
  assert.ok(Math.abs(run.speed / walk.speed - 1.4) < 0.02)
  assert.ok(walk.skid < 0.4 && run.skid > walk.skid * 1.8)
  assert.ok(run.leap > walk.leap * 1.3)
})

test('a shove on the run or a follow-up frees the ball, and a spin leaves the shover stumbling', () => {
  for (const how of ['standing', 'running', 'follow-up', 'spin'] as const) {
    const { match, me, rival } = practice({ home: 'deep' })
    give(match, rival, 0, 0)
    place(me, -0.9, 0)
    if (how === 'running') Object.assign(me, { running: true, vx: me.topSpeed })
    if (how === 'follow-up') rival.begin('stagger')
    if (how === 'spin') rival.begin('spin')

    match.advance(0.1, shove)
    const cues = types(match)
    assert.equal(cues.includes('strip'), how === 'running' || how === 'follow-up', how)
    assert.equal(cues.includes('ankles'), how === 'spin', how)
    assert.equal(match.holder, how === 'standing' || how === 'spin' ? rival : null, how)
    assert.equal(me.action, how === 'spin' ? 'stagger' : 'attack', how)
  }
})

test('being shoved into the pool wall puts a player on the floor', () => {
  const { match, me, rival } = practice({ home: 'deep' })
  match.holder = null
  Object.assign(match.ball, { x: 8, z: 5 })
  place(me, 0, -halfWidth + 1.35, Math.PI)
  place(rival, 0, -halfWidth + 0.45)

  // Without a run-up, Sable only staggers someone in the open.
  match.advance(0.1, shove)
  assert.equal(rival.action, 'stagger')
  match.advance(0.15)
  assert.ok(saw(match, 'slam'))
  assert.equal(rival.action, 'down')
})

test('only the side that conceded may collect the ball, and it is shielded while it does', () => {
  const { match, me, rival } = practice()
  give(match, me, hoopX - 1, 0)
  match.advance(0.08, shoot)
  match.advance(0.62)
  assert.deepEqual(match.score, [2, 0])
  assert.equal(match.claim?.side, 1)

  // The scorer lands right by the ball and still cannot touch it.
  const { clock } = match
  match.advance(1.2)
  assert.equal(match.holder, null)
  assert.equal(match.clock, clock)
  assert.ok(match.ball.y < 2)

  place(rival, match.ball.x, match.ball.z)
  match.advance(0.1)
  assert.equal(match.holder, rival)
  assert.ok(rival.shield > 0)

  place(me, rival.x - 0.8, rival.z)
  match.advance(0.12, shove)
  assert.ok(!saw(match, 'strip'))
  assert.equal(match.holder, rival)
})

test('a shot in the air beats the buzzer, and a tie is settled by the next basket', () => {
  const { match, me } = practice()
  match.score[1] = 2
  give(match, me, hoopX - 4, 0)
  match.clock = me.apex + 0.1

  match.advance(me.apex, shoot)
  match.advance(0.4)
  assert.equal(match.clock, 0)
  assert.equal(match.winner, null)

  match.advance(1.6)
  assert.deepEqual(match.score, [2, 2])
  assert.ok(match.overtime)
  assert.equal(match.winner, null)

  give(match, me, hoopX - 1, 0)
  match.advance(0.08, shoot)
  // Long enough for the ball to land, which is when the basket is settled.
  match.advance(1.6)
  assert.deepEqual(match.score, [4, 2])
  assert.equal(match.winner, 0)
})

test('the person keeps the same player through every pass, and gets the ball by calling for it', () => {
  const { match, me } = practice()
  const mate = match.mate(me)
  give(match, me, 0, 0)
  place(mate, 4, 1)

  // After the pass, the stick still moves the passer.
  match.advance(0.02, { ...idle, pass: true })
  match.advance(0.7, { ...idle, z: -1 })
  assert.equal(match.holder, mate)
  assert.equal(match.people[0], me.index)
  assert.ok(me.z < -1)

  let returned = false
  match.advance(0.02, { ...idle, pass: true })
  for (let t = 0; t < 1.5 && !returned; t += 0.05) {
    match.advance(0.05)
    returned = match.holder === me
  }
  assert.ok(returned)
  assert.equal(match.people[0], me.index)
})

test('a teammate brings the ball in when the person is nearer but does nothing', () => {
  const { match, me } = practice()
  const mate = match.mate(me)
  match.holder = null
  Object.assign(match.ball, { x: -8, y: 0.2, z: 0, vx: 0, vy: 0, vz: 0 })
  match.claim = { side: 0, until: match.time + 4 }
  place(me, -5, 0)
  place(mate, -2, 1)
  match.drain()
  match.advance(2.5)
  assert.equal(match.drain().find(cue => cue.type === 'catch')?.player, mate)
})

test('half-time keeps the score, sends every hoop home and restarts with a tip-off', () => {
  const { match, me } = practice({ halves: 2, seconds: 20 }, 0, true)
  match.score[1] = 3
  const stolen = match.hoops[5]!
  stolen.hang({ side: 0, board: 0, slot: 1 })
  give(match, me, 0, 0)
  match.clock = 0.05

  match.advance(0.3, { ...idle, x: 1 })
  assert.ok(match.interval)
  assert.equal(match.winner, null)
  match.advance(1)
  assert.equal(match.half, 1)

  match.startSecondHalf()
  assert.deepEqual([match.half, match.clock, match.holder], [2, 20, null])
  assert.deepEqual(stolen.perch, stolen.home)
  assert.equal(match.stack(1).length, 3)
  assert.ok(match.time < 0 && me.action === 'free')
  assert.deepEqual(match.score, [0, 3])

  match.advance(3.1)
  assert.ok(match.live && saw(match, 'tip'))
  match.clock = 0.01
  match.holder = null
  match.advance(0.1)
  assert.equal(match.winner, 1)
})

test('a teammate told to fetch crosses the court for a fallen hoop, and otherwise stays with the play', () => {
  for (const plan of ['free', 'fetch'] as const) {
    const { match, me } = practice({ seed: 3 }, 0, true)
    const mate = match.mate(me)
    give(match, me, 6, 4)
    place(mate, 5, 0)
    const hoop = match.hoops[4]!
    hoop.release(0, 0, 0)
    Object.assign(hoop, { x: -5, y: 0.06, z: 0, age: 1 })

    match.orders[0] = plan
    match.advance(2.6)
    assert.equal(mate.hoop === hoop, plan === 'fetch', plan)
  }
})

test('rivals close in on someone who sits on the ball, even the steadiest player in a corner', () => {
  for (const level of ['chill', 'scrappy', 'ruthless'] as const) {
    for (let seed = 1; seed <= 4; seed++) {
      const match = new Match({ level, seed, home: 'puddle', pick: 1 })
      match.advance(3 + step)
      const me = match.players[match.people[0]!]!
      give(match, me, -10.6, 5.6)

      let kept = 0
      for (; match.holder === me && kept < 60; kept += 0.1) match.advance(0.1)
      assert.ok(kept < 30, `${level}, seed ${seed}: kept it for ${kept.toFixed(0)} s`)
    }
  }
})

test('a tap between two simulated steps still counts', () => {
  const { match, me } = practice()
  place(me, 0, 0)
  match.holder = null
  Object.assign(match.ball, { x: 8, z: 5 })

  match.advance(0.001, shoot)
  match.advance(0.001)
  match.advance(step)
  assert.equal(me.action, 'jump')
})

test('computer players finish lively matches inside the pool at every level', () => {
  for (const level of ['chill', 'scrappy', 'ruthless'] as const) {
    const seen = new Set<CueType>()
    let points = 0

    for (let seed = 1; seed <= 4; seed++) {
      const match = new Match({ level, seed, human: false })
      for (let i = 0; i < 120 * 400 && match.winner === null; i++) {
        match.advance(step)
        for (const cue of match.drain()) seen.add(cue.type)

        // No hoop is ever lost, shared or in two places at once.
        const slots = match.hoops.flatMap(({ perch }) => perch ? [`${perch.side}${perch.board}${perch.slot}`] : [])
        assert.equal(new Set(slots).size, slots.length)
        for (const hoop of match.hoops) {
          assert.ok(!hoop.perch || !hoop.carrier)
          assert.equal(match.players.filter(player => player.hoop === hoop).length, hoop.carrier ? 1 : 0)
          assert.ok(Math.abs(hoop.x) <= halfLength && Math.abs(hoop.z) <= halfWidth && hoop.y >= 0)
        }

        // Nor does anyone ever hold two things, or a prop have two owners.
        for (const player of match.players) {
          const loads = [match.holder === player, player.hoop, player.prop, player.ring].filter(Boolean)
          assert.ok(loads.length <= 1 || (player.hoop === null && player.prop === null && !(player.ring && match.holder === player)))
          for (const prop of [player.prop, player.ring, player.ride]) assert.ok(!prop || prop.owner === player)
        }

        for (const { x, y, z } of [match.ball, ...match.players]) {
          assert.ok(Math.abs(x) <= halfLength && Math.abs(z) <= halfWidth && y >= 0)
        }
      }

      assert.notEqual(match.winner, null)
      points += match.score[0] + match.score[1]
    }

    assert.ok(points / 4 > 14)
    for (const type of ['dunk', 'skill', 'shoot', 'swish', 'pass', 'strip', 'block', 'slam', 'loose', 'lift', 'hung', 'stolen'] as const) {
      assert.ok(seen.has(type), `${level} never produced a ${type}`)
    }
  }
})
