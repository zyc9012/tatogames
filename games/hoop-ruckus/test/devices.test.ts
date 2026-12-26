import assert from 'node:assert/strict'
import { test } from 'node:test'

import { actionOf, devices, readPad } from '../src/ui/devices.ts'

const codes = [
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyQ', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight',
  'Comma', 'Period', 'Slash', 'KeyM', 'Numpad0', 'Numpad1', 'Numpad2', 'Numpad3',
]

const gamepad = (axes: number[], ...pressed: number[]) =>
  ({ axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), touched: false, value: 0 })) })

test('two people on one keyboard share no keys, and each can do everything', () => {
  for (const code of codes) assert.ok(!(actionOf('left', code) && actionOf('right', code)), code)
  for (const device of ['left', 'right'] as const) {
    const able = new Set(codes.map(code => actionOf(device, code)).filter(Boolean))
    assert.deepEqual([...able].sort(), ['down', 'left', 'pass', 'plan', 'right', 'shoot', 'shove', 'up'])
  }
  // P pauses the match for everybody.
  for (const device of devices) assert.equal(actionOf(device, 'KeyP'), null)
})

test('a gamepad ignores a loose stick, walks part of the way and runs at the edge', () => {
  const loose = readPad(gamepad([0.15, -0.1]), false)
  assert.ok(loose.x === 0 && loose.z === 0 && !loose.run)

  const walk = readPad(gamepad([0.7, 0]), false)
  assert.ok(walk.x > 0.9 && !walk.run)
  assert.ok(readPad(gamepad([0.98, 0]), false).run)
  // Easing off a little does not end a run, though it would not start one.
  assert.deepEqual([true, false].map(running => readPad(gamepad([0.86, 0]), running).run), [true, false])
})

test('a gamepad’s cross walks and its buttons act by position', () => {
  const state = readPad(gamepad([0, 0], 12, 15, 0, 9), false)
  assert.deepEqual([state.x, state.z, state.run, state.ways], [1, -1, false, ['up', 'right']])
  assert.deepEqual([state.shoot, state.shove, state.pass, state.plan, state.menu], [true, false, false, false, true])
})
