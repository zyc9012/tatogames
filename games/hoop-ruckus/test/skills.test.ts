import assert from 'node:assert/strict'
import { test } from 'node:test'

import { heading, hoopX } from '../src/simulation/court.ts'
import { Match, step, type Setup } from '../src/simulation/match.ts'
import { idle } from '../src/simulation/player.ts'
import { roster, teams, type PlayerId, type TeamId } from '../src/simulation/roster.ts'
import { ready } from '../src/simulation/shooting.ts'
import { give, place, practice, shoot, sideline, types } from './practice.ts'

const run = { ...idle, x: 1, run: true }
const everyone = Object.keys(roster) as PlayerId[]

// Puts one of the four at the end of a run-up, the given distance from the hoop.
function primed(id: PlayerId, range: number, setup: Setup = {}) {
  const home = id === 'juno' || id === 'bram' ? 'puddle' : 'deep'
  const { match, me, rival } = practice({ home, ...setup }, id === 'juno' || id === 'sable' ? 0 : 1)
  give(match, me, hoopX - range, 0)
  Object.assign(me, { running: true, runUp: 4, vx: me.topSpeed })
  return { match, me, rival }
}

test('the third running step opens a short window, and walking never does', () => {
  const { match, me } = practice()
  give(match, me, -10, 0)
  let opened = 0
  let closed = 0
  for (let t = step; t < 2 && !closed; t += step) {
    match.advance(step, run)
    if (me.primed) opened ||= t
    else if (opened) closed = t
  }

  assert.ok(opened > 0.4 && opened < 0.9)
  assert.ok(closed - opened > 0.2 && closed - opened < 0.4)
  assert.deepEqual(match.drain().filter(cue => cue.type === 'step').map(cue => cue.power), [1, 2, 3])

  give(match, me, -10, 0)
  match.advance(2, { ...idle, x: 1 })
  assert.equal(me.steps, 0)
})

test('shoot fires the skill on the third step and takes an ordinary shot before it', () => {
  for (const id of everyone) {
    for (const runUp of [2, 4]) {
      const { match, me } = primed(id, 6)
      me.runUp = runUp
      match.advance(step, { ...run, shoot: true })
      assert.equal(types(match).includes('skill'), runUp === 4, `${id} at ${runUp} m`)
    }
  }
})

// Fires a skill from a spot on the court, measured towards the hoops the player shoots at,
// and returns whether it went in. Nobody else is around. Null means it is out of range.
function fire(id: PlayerId, x: number, z: number, { seed = 3, away = false, prepare = (_match: Match) => {} } = {}) {
  const team = (Object.keys(teams) as TeamId[]).find(name => teams[name].includes(id))!
  const other = team === 'puddle' ? 'deep' : 'puddle'
  const index = teams[team].indexOf(id) + (away ? 2 : 0)
  const match = new Match({ home: away ? other : team, away: away ? team : other, people: [index], seed, halves: 1, props: false })
  match.advance(3 + step)
  for (const player of match.players) sideline(player)

  const me = match.players[index]!
  const end = heading(me.side)
  give(match, me, end * x, z)
  me.facing = me.bearing({ x: end * hoopX, z: 0 })
  Object.assign(me, { running: true, runUp: 4, vx: Math.sin(me.facing) * me.topSpeed, vz: Math.cos(me.facing) * me.topSpeed })
  prepare(match)
  if (!ready(match, me)) return null

  match.advance(step, { ...idle, x: end, run: true, shoot: true })
  // An Updraft needs one more press at the top, and a Pollen Puff and the like keep the ball.
  match.advance(0.3)
  match.advance(step, { ...idle, shoot: roster[id].skill === 'updraft' })
  for (let t = 0; t < 7 && !match.score[me.side]; t += 0.25) match.advance(0.25)
  return match.score[me.side] > 0
}

// The skills that send the ball at the hoops, rather than keep hold of it.
const aimed = everyone.filter(id => !['pollen', 'sandbag', 'halftime'].includes(roster[id].skill))

test('left alone, a skill goes in from anywhere in its range, however far from the middle line', () => {
  for (const id of aimed) {
    let tried = 0
    for (const x of [-2, 0.5, 3, 5.5, 7.5, 9, 10.2]) {
      for (const z of [-5.4, -2.7, 0, 1.4, 4]) {
        for (const away of [false, true]) {
          const scored = fire(id, x, z, { away, seed: 3 + tried })
          if (scored === null) continue
          tried++
          assert.ok(scored, `${roster[id].skill} from ${x}, ${z}${away ? ' for the away side' : ''}`)
        }
      }
    }
    assert.ok(tried > 20, `${id} fired ${tried} times`)
  }
})

test('neither wind nor a shut hoop further up spoils the aim of a skill', () => {
  for (const id of aimed) {
    for (const [x, z] of [[2.5, -4], [4, 0], [5, 3]] as const) {
      const windy = fire(id, x, z, { prepare: match => Object.assign(match.venue.wind, { x: -2.9, z: 1.5 }) })
      assert.notEqual(windy, false, `${roster[id].skill} in the wind`)
      const under = fire(id, x, z, { prepare: match => { match.stack(0).at(-1)!.vine = 1 } })
      assert.notEqual(under, false, `${roster[id].skill} under a shut hoop`)
    }
  }
})

test('a Skipping Stone is picked off by a rival standing in its path', () => {
  const { match, rival } = primed('juno', 7)
  place(rival, hoopX - 3.6, 0, -Math.PI / 2)
  match.advance(step, { ...run, shoot: true })
  match.advance(0.5)

  assert.ok(types(match).includes('steal'))
  assert.equal(match.holder, rival)
})

test('a Cloudburst can be swatted by a rival who jumps as it comes down', () => {
  let swatted = 0
  for (let seed = 1; seed <= 20; seed++) {
    const { match, rival } = primed('sable', 8, { seed, level: 'ruthless' })
    place(rival, hoopX - 1, 0, -Math.PI / 2)
    match.advance(step, { ...run, shoot: true })
    match.advance(2.6)
    if (types(match).includes('block')) swatted++
  }
  assert.ok(swatted >= 4 && swatted < 20, `swatted ${swatted} of 20`)
})

test('an Undertow sweeps aside a rival in front but loses the ball to a shove from the side', () => {
  for (const from of ['front', 'side'] as const) {
    const { match, me, rival } = primed('moss', 7)
    match.advance(step, { ...run, shoot: true })
    assert.equal(me.action, 'charge')

    if (from === 'front') place(rival, me.x + 0.8, 0, -Math.PI / 2)
    else place(rival, me.x + 0.25, 0.8, Math.PI)
    rival.begin('attack')
    rival.t = 0.05
    match.advance(step * 2)

    assert.equal(match.holder, from === 'front' ? me : null)
    assert.equal(rival.action, from === 'front' ? 'down' : 'attack')
  }
})

test('a Cannonball cannot be blocked and flattens rivals under the hoop', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const { match, me, rival } = primed('bram', 5, { seed })
    match.advance(0.6, { ...shoot, ...run, shoot: true })
    place(rival, hoopX - 0.9, 0.2, -Math.PI / 2)
    rival.jump('jump')
    match.advance(2)

    const cues = types(match)
    assert.ok(cues.includes('cannonball') && !cues.includes('block'))
    assert.equal(match.score[0], 2)
    assert.equal(me.stats.dunks, 1)
    assert.ok(cues.includes('hit'))
  }
})
