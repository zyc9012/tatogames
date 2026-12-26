import assert from 'node:assert/strict'
import { test } from 'node:test'

import { DoubleTap } from '../src/ui/double-tap.ts'

test('two quick taps the same way start a run that lasts until every direction is released', () => {
  const taps = new DoubleTap()
  taps.press('right', 1000)
  assert.equal(taps.running, false)
  taps.press('right', 1200)
  assert.equal(taps.running, true)

  // Turning on the way does not break the run.
  taps.press('up', 1900)
  assert.equal(taps.running, true)
  taps.stop()
  assert.equal(taps.running, false)

  taps.press('right', 3000)
  taps.press('up', 3100)
  assert.equal(taps.running, false)
  taps.press('up', 3600)
  assert.equal(taps.running, false)
})
