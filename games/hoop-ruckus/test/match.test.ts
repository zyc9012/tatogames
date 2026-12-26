import assert from 'node:assert/strict'
import { test } from 'node:test'

import { halfLength, halfWidth, hoopX } from '../src/simulation/court.ts'
import { Match, step, type CueType, type Setup } from '../src/simulation/match.ts'
import { idle, type Input, type Player } from '../src/simulation/player.ts'

const shoot: Input = { ...idle, shoot: true }
const shove: Input = { ...idle, shove: true }

// A match past the tip-off, with everyone but the person's player out of the way.
function practice(setup: Setup = {}) {
  const match = new Match({ seed: 7, ...setup })
  match.advance(3 + step)

  for (const player of match.players) {
    if (player.index !== 0) sideline(player)
  }
  match.control = 0
  give(match, match.players[0]!, 0, 0)
  return { match, me: match.players[0]!, rival: match.players[2]! }
}

function sideline(player: Player) {
  player.begin('down')
  player.t = -1e6
  Object.assign(player, { x: -9, y: 0, z: player.index * 1.2 - 2, vx: 0, vy: 0, vz: 0 })
}

function place(player: Player, x: number, z: number, facing = Math.PI / 2) {
  player.begin('free')
  Object.assign(player, { x, y: 0, z, vx: 0, vy: 0, vz: 0, facing, cooldown: 0, running: false })
}

function give(match: Match, player: Player, x: number, z: number) {
  place(player, x, z)
  match.holder = match.last = player
  match.claim = null
  match.drain()
}

const types = (match: Match) => match.drain().map(cue => cue.type)
const saw = (match: Match, type: CueType) => types(match).includes(type)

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
    return [match.score, match.charge, match.clock, x, y, z, match.players.map(p => [p.x, p.y, p.z, p.action, p.stats])]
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

  assert.ok(made(0) > 0.85)
  assert.ok(made(-0.2) < 0.55)
  assert.ok(made(0.2) < 0.55)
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
    const { match, me, rival } = practice()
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
    assert.equal(me.action, how === 'spin' ? 'stagger' : 'shove', how)
  }
})

test('being shoved into the pool wall puts a player on the floor', () => {
  const { match, me, rival } = practice()
  match.holder = null
  Object.assign(match.ball, { x: 8, z: 5 })
  place(me, 0, -halfWidth + 1.35, Math.PI)
  place(rival, 0, -halfWidth + 0.45)

  // Without a run-up, Juno only staggers someone of Sable's build in the open.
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

test('a full meter turns a run at the hoop into an unstoppable three-point Cannonball', () => {
  for (const full of [false, true]) {
    const { match, me, rival } = practice()
    give(match, me, hoopX - 5, 0)
    place(rival, hoopX - 1.4, 0, -Math.PI / 2)
    match.charge[0] = full ? 1 : 0

    match.advance(0.1, { ...shoot, x: 1 })
    assert.equal(me.action, full ? 'dunk' : 'shoot')
    if (!full) continue

    assert.equal(match.charge[0], 0)
    match.advance(3)
    const cues = types(match)
    assert.ok(cues.includes('cannonball'))
    assert.deepEqual(match.score, [3, 0])
  }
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
  match.advance(1)
  assert.deepEqual(match.score, [4, 2])
  assert.equal(match.winner, 0)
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

        for (const { x, y, z } of [match.ball, ...match.players]) {
          assert.ok(Math.abs(x) <= halfLength && Math.abs(z) <= halfWidth && y >= 0)
        }
      }

      assert.notEqual(match.winner, null)
      points += match.score[0] + match.score[1]
    }

    assert.ok(points / 4 > 14)
    for (const type of ['dunk', 'cannonball', 'shoot', 'swish', 'pass', 'strip', 'block', 'slam'] as const) {
      assert.ok(seen.has(type), `${level} never produced a ${type}`)
    }
  }
})
