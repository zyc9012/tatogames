import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Device } from '../src/ui/devices.ts'
import { alone, pairUp, people, sit, type Seats } from '../src/ui/party.ts'

const keyboard: Device[] = ['left', 'right']

test('a second person splits the keyboard, and leaving gives it all back', () => {
  const two = sit(alone, 2, 'right', keyboard)
  assert.deepEqual(two, ['left', null, 'right', null])
  assert.deepEqual(sit(two, 2, null, keyboard), alone)
  // Taking the other one's keys swaps them.
  assert.deepEqual(sit(two, 0, 'right', keyboard), ['right', null, 'left', null])
  assert.deepEqual(sit(two, 1, 'left', keyboard), two)
})

test('nobody is ever left without controls, and no device has two owners', () => {
  const around: Device[] = [...keyboard, 'pad0']
  const queue: Seats[] = [alone]
  const seen = new Set<string>()
  while (queue.length) {
    const seats = queue.pop()!
    if (seen.has(String(seats))) continue
    seen.add(String(seats))
    const used = seats.filter(Boolean)
    assert.ok(seats[0] && new Set(used).size === used.length, String(seats))
    if (used.length > 1) assert.ok(!used.includes('solo'), String(seats))
    for (let seat = 0; seat < 4; seat++) for (const device of [null, ...around]) queue.push(sit(seats, seat, device, around))
  }
  assert.ok(seen.size > 20)
})

test('people keep their places, whichever of the pair the first one plays', () => {
  assert.deepEqual(people(alone, 1, false), [{ device: 'solo', index: 1 }])
  assert.deepEqual(people(pairUp(false, keyboard), 1, false), [{ device: 'left', index: 1 }, { device: 'right', index: 0 }])
  assert.deepEqual(people(pairUp(true, [...keyboard, 'pad2']), 0, false), [{ device: 'left', index: 0 }, { device: 'pad2', index: 2 }])
  // Nobody can play for the rivals in the cup.
  assert.deepEqual(people(pairUp(true, keyboard), 0, true), [{ device: 'solo', index: 0 }])
})
