import assert from 'node:assert/strict'
import { test } from 'node:test'

import { hoopX } from '../src/simulation/court.ts'
import { step } from '../src/simulation/match.ts'
import { idle } from '../src/simulation/player.ts'
import { roster, teams, type PlayerId, type TeamId } from '../src/simulation/roster.ts'
import { give, place, practice, shoot, types } from './practice.ts'

const run = { ...idle, x: 1, run: true }

// The person's player at the end of a run-up, this far from the hoop, with a rival in reserve.
function primed(id: PlayerId, range: number, seed = 7) {
  const home = (Object.keys(teams) as TeamId[]).find(team => teams[team].includes(id))!
  const { match, me } = practice({ home, away: home === 'puddle' ? 'deep' : 'puddle', seed }, teams[home].indexOf(id) as 0 | 1, true)
  give(match, me, hoopX - range, 0)
  Object.assign(me, { running: true, vx: me.topSpeed, runUp: 4 })
  return { match, me, rivals: match.rivals(me) }
}

test('every player has a skill of their own, and firing it ends the run-up', () => {
  const skills = Object.values(roster).map(traits => traits.skill)
  assert.equal(new Set(skills).size, skills.length)

  for (const { id, skill } of Object.values(roster)) {
    const { match, me } = primed(id, 5)
    match.advance(step, { ...run, shoot: true })
    assert.ok(types(match).includes('skill'), skill)
    assert.ok(me.runUp < 1, skill)
    // Whatever it does, the match carries on from it.
    match.advance(8)
    assert.ok(['free', 'jump', 'pass', 'down', 'rise', 'stagger'].includes(me.action), `${skill} ended in ${me.action}`)
  }
})

test('the shooting skills go in often enough to be worth the run, but not every time', () => {
  for (const id of ['zia', 'fern', 'dewey', 'viola', 'gus', 'dot'] as const) {
    let made = 0
    for (let seed = 1; seed <= 40; seed++) {
      const { match, me } = primed(id, 6, seed)
      match.advance(step, { ...run, shoot: true })
      match.advance(6.5)
      if (me.stats.points) made++
    }
    assert.ok(made >= 14 && made <= 39, `${id} made ${made} of 40`)
  }
})

test('a Creeper rolls along the floor, where a rival in its way picks it off', () => {
  for (const blocked of [false, true]) {
    const { match, me, rivals } = primed('fern', 7)
    match.advance(step, { ...run, shoot: true })
    if (blocked) place(rivals[0]!, hoopX - 3, 0, -Math.PI / 2)
    match.advance(1)
    assert.equal(match.holder, blocked ? rivals[0] : null)
    assert.equal(match.last, blocked ? rivals[0] : me)
  }
})

test('pollen, sandbags and half time trouble the rivals while the ball stays put', () => {
  const sneeze = primed('basil', 6)
  place(sneeze.rivals[0]!, hoopX - 3, 0)
  place(sneeze.rivals[1]!, hoopX - 14, 0)
  sneeze.match.advance(step, { ...run, shoot: true })
  assert.deepEqual(sneeze.rivals.map(rival => rival.standing), [false, true])
  assert.equal(sneeze.match.holder, sneeze.me)

  // A bag lands where a rival stood when it was called, so moving on is enough.
  const drop = primed('hobb', 8)
  for (const [i, rival] of drop.rivals.entries()) {
    place(rival, 0, i * 4 - 2)
    rival.begin('attack')
    rival.t = -5
  }
  drop.match.advance(step, { ...run, shoot: true })
  drop.rivals[1]!.x += 2.5
  drop.match.advance(0.9)
  assert.deepEqual(drop.rivals.map(rival => rival.action === 'down' || rival.action === 'rise'), [true, false])
  assert.equal(drop.match.holder, drop.me)

  const slow = primed('tilly', 9)
  slow.match.advance(step, { ...run, shoot: true })
  const [rival] = slow.rivals
  rival!.begin('down')
  slow.match.advance(1)
  assert.ok(Math.abs(rival!.t - 0.5) < 0.02 && slow.match.dragged(rival!) && !slow.match.dragged(slow.me))
})

test('a Big Bell floors rivals on the ground but not one in the air', () => {
  const { match, me, rivals } = primed('gus', 6)
  place(rivals[0]!, me.x + 1.5, 0.4)
  place(rivals[1]!, me.x + 1.5, -0.6)
  Object.assign(rivals[1]!, { action: 'jump', y: 1, vy: 3 })
  match.advance(step, { ...run, shoot: true })
  assert.deepEqual(rivals.map(rival => rival.action), ['down', 'jump'])
})

test('a Hot Rivet that misses burns the first rival to touch it', () => {
  for (let seed = 1; seed < 80; seed++) {
    const { match, me, rivals } = primed('zia', 9, seed)
    match.advance(step, { ...run, shoot: true })
    for (let t = 0; t < 1.6 && match.shot; t += step) match.advance(step)
    if (me.stats.points || match.holder || match.time > match.hot) continue

    const { ball } = match
    place(rivals[0]!, ball.x, ball.z)
    ball.y = Math.min(ball.y, 1)
    match.drain()
    match.advance(step * 2)
    assert.ok(types(match).includes('scorch'))
    assert.equal(rivals[0]!.action, 'stagger')
    return
  }
  assert.fail('every rivet went in')
})

test('an Updraft carries its player up for a dunk on the top board', () => {
  const { match, me } = primed('pip', 5)
  match.advance(step, { ...run, shoot: true })
  assert.ok(me.soaring && match.holder === me)
  match.advance(0.3, run)
  match.advance(step, shoot)
  assert.equal(me.action, 'dunk')
  match.advance(2.5)
  assert.equal(match.score[0], 4)
})
