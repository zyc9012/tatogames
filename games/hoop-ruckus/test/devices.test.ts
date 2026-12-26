import assert from 'node:assert/strict'
import { test } from 'node:test'

import { readPad } from '../src/ui/devices.ts'

const gamepad = (axes: number[], ...pressed: number[]) =>
  ({ axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), touched: false, value: 0 })) })

test('a gamepad ignores a loose stick, walks part of the way and runs at the edge', () => {
  const loose = readPad(gamepad([0.15, -0.1]), false)
  assert.ok(loose.x === 0 && loose.z === 0 && !loose.run)

  const walk = readPad(gamepad([0.7, 0]), false)
  assert.ok(walk.x > 0.9 && !walk.run)
  assert.ok(readPad(gamepad([0.98, 0]), false).run)
  // Easing off a little does not end a run, though it would not start one.
  assert.deepEqual([true, false].map(edge => readPad(gamepad([0.86, 0]), edge).run), [true, false])
})

test('a gamepad’s cross walks, any shoulder button runs, and the rest act by position', () => {
  const state = readPad(gamepad([0, 0], 12, 15, 0, 9), false)
  assert.deepEqual([state.x, state.z, state.run], [1, -1, false])
  for (const shoulder of [4, 5, 6, 7]) {
    // Holding one does not count as the stick being at its edge, which outlasts it.
    const { run, edge } = readPad(gamepad([0, 0], 15, shoulder), false)
    assert.deepEqual([run, edge], [true, false], String(shoulder))
  }
  assert.deepEqual([state.shoot, state.shove, state.pass, state.plan, state.menu], [true, false, false, false, true])
})
