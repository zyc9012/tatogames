import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Navigation } from '../src/ai/navigation.ts'
import { Walker } from '../src/ai/walker.ts'
import { block } from '../src/maps/geometry.ts'
import { slopeAt } from '../src/simulation/collision.ts'
import { hipsAt } from '../src/simulation/gait.ts'

test('the hips turn towards the way of travel, and away from it to walk backwards', () => {
  const ahead = hipsAt(4, 0)
  assert.ok(hipsAt(4, 1) > ahead + .5 && hipsAt(4, -1) < ahead - .5)
  assert.ok(hipsAt(4, 2.6) < ahead - .2 && hipsAt(4, -2.6) > ahead + .2)
  for (const way of [-3, -1, 1, 3]) assert.equal(hipsAt(0, way), hipsAt(0, 0))
})

test('the legs cover the ground that the body does, and settle after it stops', () => {
  const floor = block('paving', 0, 0, 30, 4, -1, 0)
  const start = { x: 2, y: 0, z: 2 }, goal = { x: 28, y: 0, z: 2 }
  const agent = new Walker(start, { map: new Navigation([floor], [floor]), posts: [goal], first: 0 })
  const run = (ticks: number, hold: boolean) => {
    for (let i = 0; i < ticks; i++) agent.step([floor], [], { hold, reload: 0 })
    return agent.current
  }

  const before = run(64, false), after = run(64, false)
  const steps = (after.stride - before.stride) / Math.PI
  assert.ok(Math.abs(steps * after.stepLength - (after.x - before.x)) < .01)
  assert.ok(steps > 2.5 && steps < 4)

  // The body stands before the last step has come to an end.
  const end = run(16, true)
  assert.ok(agent.body.speed < .1 && end.vx > .3)
  const rest = run(24, true)
  assert.ok(Math.abs(rest.vx) < .1 && Math.abs(rest.hips - hipsAt(0, 0)) < .05)
})

test('a body follows the bed of a stair or a ramp below its middle, but stands on a crate that is on one', () => {
  const ramp = { ...block('paving', 0, -2, 4, 2, -1, 0), dx: .5 }
  const level = [block('paving', -4, -2, 0, 2, -1, 0), block('paving', 4, -2, 8, 2, -1, 2)]
  const treads = Array.from({ length: 10 }, (_, i) => block('step', i * .4, -2, (i + 1) * .4, 2, -.01, (i + 1) * .2))
  const crate = block('crate', 2, -.5, 2.6, .5, 0, 1.6)
  const stair = [...level, ramp, ...treads], slope = [...level, ramp, crate]

  // The edge of the body already stands on the tread ahead, or on the landing.
  for (const [world, x, y, bed] of [[stair, 1, .8, .5], [stair, -.1, .2, 0], [stair, 3.9, 2, 1.95], [slope, 1, .5, .5]] as const) {
    assert.ok(Math.abs(slopeAt(world, { x, y, z: 0 })!.y - bed) < 1e-9)
  }
  assert.equal(slopeAt(slope, { x: 2.8, y: 1.6, z: 0 }), undefined)
  assert.equal(slopeAt(stair, { x: -2, y: 0, z: 0 }), undefined)
})
