import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Lido } from '../src/maps/lido/rules.ts'
import { idle } from '../src/simulation/player.ts'
import { give, place, practice, shoot, types } from './practice.ts'

test('the drain warns before it erupts, then throws up whoever stands on it for a top-board dunk', () => {
  const { match, me, rival } = practice({}, 0, true)
  give(match, me, 0, 0)
  // Held where he is, or he would wander over the drain himself.
  place(rival, 2.5, 3)
  rival.begin('attack')
  rival.t = -9
  const lido = match.venue as Lido
  Object.assign(lido, { drain: 'quiet', left: 0.01 })

  match.advance(1.5)
  assert.ok(types(match).includes('gurgle'))
  assert.equal(lido.drain, 'gurgling')
  assert.equal(me.y, 0)

  // Moving with the jet carries the leap towards the hoops.
  match.advance(0.35, { ...idle, x: 1 })
  assert.equal(types(match).filter(type => type === 'launch').length, 1)
  assert.ok(me.soaring && me.y > 1)
  assert.equal(match.holder, me)
  assert.equal(rival.soaring, false)

  match.advance(0.1, { ...shoot, x: 1 })
  assert.equal(me.action, 'dunk')
  match.advance(3)
  assert.equal(match.score[0], 4)
})

test('runners slip on a flooded patch and lose the ball, but walkers cross it', () => {
  for (const run of [false, true]) {
    const { match, me } = practice()
    const flood = (match.venue as Lido).floods[0]!
    Object.assign(flood, { size: 2.2, left: 6 })
    give(match, me, flood.x - 4, flood.z)

    let fell = false
    for (let t = 0; t < 1.9; t += 0.05) {
      match.advance(0.05, { ...idle, x: 1, run })
      if (me.action === 'down') fell = true
    }
    assert.equal(fell, run)
    assert.equal(match.holder === me, !run)
    assert.equal(types(match).includes('slip'), run)
    if (!run) assert.ok(me.x > flood.x + 2)
  }
})
