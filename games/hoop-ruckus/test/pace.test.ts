import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Pace, qualities } from '../src/render/pace.ts'

const last = qualities.length - 1
// Plays for a while on a device that takes this long to draw a frame at each level.
function play(pace: Pace, cost: (level: number) => number, frames = 1200) {
  for (let i = 0; i < frames; i++) pace.tick(cost(pace.level))
  return pace.level
}

test('a device that keeps up stays at the best quality, whatever hitches there are', () => {
  let frame = 0
  assert.equal(play(new Pace(), () => frame++ % 9 ? 16.7 : 90), 0)
  assert.equal(play(new Pace(), () => frame++ % 2 ? 400 : 16.7), 0)
})

test('a slow device steps down only as far as it has to', () => {
  assert.equal(play(new Pace(), level => [34, 16.7, 16.7, 16.7][level]!), 1)
  // The first step does not show on a screen that waits for whole frames.
  assert.equal(play(new Pace(), level => [33.3, 33.3, 16.7, 16.7][level]!), 2)
  assert.equal(play(new Pace(), level => [80, 60, 45, 30][level]!), last)
})

test('quality comes back when lowering it does not help', () => {
  assert.equal(play(new Pace(), () => 33.3), 0)
  assert.equal(play(new Pace(1), () => 33.3), 1)
})
