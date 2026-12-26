import assert from 'node:assert/strict'
import { test } from 'node:test'

import { sweep, type Sweep } from '../src/render/framing.ts'

type Point = { x: number; y: number; z: number }

// Where the camera ends up after three seconds, and how far from its middle somebody is, from 0 there to 1 at the edge.
function settle(me: Point, ball: number, aspect: number, hanging: boolean) {
  let view: Sweep | null = null
  for (let i = 0; i < 180; i++) view = sweep(view, [me], { x: ball, y: 0.17, z: 0 }, aspect, hanging, 1 / 60)
  return { ...view!, off: Math.abs(me.x - view!.focus) / view!.span }
}

test('somebody stealing a hoop while the ball is at the other end gets the picture to themselves', () => {
  const [hanging, walking] = [{ x: -8.9, y: 1.7, z: 0 }, { x: -8, y: 0, z: 1 }]
  for (const aspect of [16 / 9, 10 / 9, 7 / 9, 0.46]) {
    const note = `aspect ${aspect.toFixed(2)}`
    const usual = settle({ x: 0, y: 0, z: 0 }, 0, aspect, false)
    const up = settle(hanging, 9, aspect, true)
    assert.ok(up.off < 0.35, `${note}: hanging ${up.off.toFixed(2)} from the middle`)
    assert.ok(up.span < usual.span * 0.75 && up.height > usual.height, note)

    // Pausing draws the same moment again, which must not move the camera.
    const paused = sweep(up, [hanging], { x: 9, y: 0.17, z: 0 }, aspect, true, 0)
    assert.ok(Math.abs(paused.focus - up.focus) < 0.05 && paused.regard === up.regard, note)

    // On the way there it does not zoom out after the ball either.
    const alone = settle(walking, 9, aspect, false)
    assert.ok(alone.off < 0.5, `${note}: walking ${alone.off.toFixed(2)} from the middle`)
    assert.ok(alone.span < usual.span * 1.01, note)

    // With the ball close by, both are in the picture.
    const near = settle(walking, -4, aspect, false)
    assert.ok(near.off < 0.85 && Math.abs(-4 - near.focus) / near.span < 0.85, note)
  }
})
