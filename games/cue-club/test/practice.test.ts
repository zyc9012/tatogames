import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ball, canPlace, maxSpeed, Simulation, type Hit } from '../src/physics.ts'
import { Practice } from '../src/practice.ts'
import { adjustSpin, aim, Stroke } from '../src/stroke.ts'
import { halfWidth, headSpot, pockets, radius } from '../src/table.ts'

const centre = { angle: 0, side: 0, top: 0 }
const silent = () => {}

test('only a forward stroke through the ball fires, with power set by speed rather than backswing', () => {
  const stroke = new Stroke()
  assert.equal(stroke.move(-100, 10, 1), undefined)
  assert.equal(stroke.move(60, 30, 1), undefined)
  assert.equal(stroke.move(-45, 70, 1), undefined)
  assert.equal(stroke.move(15, 90, 1), undefined)

  const gentle = stroke.move(-30, 130, 1)!
  assert.equal(stroke.move(-20, 135, 1), undefined)
  stroke.move(30, 150, 1)
  const fast = stroke.move(-30, 166, 1)!

  assert.ok(gentle > 0 && fast > gentle * 2)
})

test('a hard break spreads the pack without penetration and settles identically at 30 and 144 Hz', () => {
  function run(hz: number) {
    const sim = new Simulation()
    const original = structuredClone(sim.balls)
    const hits: Hit[] = []
    sim.strike({ ...centre, speed: maxSpeed })

    for (let i = 0; i < 15 * hz && sim.moving; i++) sim.advance(1 / hz, hit => hits.push(hit))

    assert.equal(hits[0]?.type, 'ball')
    assert.equal(hits[0]?.target, 1)
    assert.ok(hits.some(hit => hit.type === 'rail'))
    assert.ok(!sim.moving)

    const moved = sim.balls.slice(1).filter(b => {
      const start = original[b.id]!
      return Math.hypot(b.x - start.x, b.z - start.z) > 0.1
    })
    assert.ok(moved.length >= 10)

    for (const b of sim.balls) {
      if (b.pocket === null) assert.ok(canPlace(sim.balls, b.id, b))
    }

    return sim.balls
  }

  assert.deepEqual(run(30), run(144))
})

test('draw and follow change cue ball travel, and side spin reverses rail deflection', () => {
  function afterContact(top: number) {
    const sim = new Simulation([ball(0, 0, 0.2), ball(1, 0, -0.04)])
    sim.strike({ ...centre, top, speed: 2.85 })
    sim.advance(0.48, silent)
    return sim.balls[0]!.vz
  }

  assert.ok(afterContact(-0.5) > 0.4)
  assert.ok(Math.abs(afterContact(0)) < 0.1)
  assert.ok(afterContact(0.5) < -0.4)

  for (const side of [-1, 1]) {
    const sim = new Simulation([ball(0, 0, 0.18)])
    const cue = aim()
    adjustSpin(cue, side * 180, 0)
    sim.strike({ ...cue, angle: Math.PI / 2, speed: 3 })
    sim.advance(0.28, silent)

    assert.ok(sim.balls[0]!.vx < 0)
    assert.ok(sim.balls[0]!.vz * side > 0.3)
  }
})

test('all six mouths accept a clean shot while a clipped side jaw can reject one', () => {
  for (const [index, p] of pockets.entries()) {
    const sim = new Simulation([ball(0, 0, 0)])
    sim.strike({ ...centre, speed: 4, angle: Math.atan2(p.x, -p.z) })
    sim.advance(2, silent)

    assert.equal(sim.balls[0]!.pocket, index)
    assert.ok(!sim.moving)
  }

  const sim = new Simulation([ball(0, 0, 0.045)])
  const contacts: string[] = []
  sim.strike({ ...centre, speed: 3, angle: Math.PI / 2 })
  sim.advance(0.6, hit => contacts.push(hit.type))
  assert.deepEqual(contacts, ['rail'])
  assert.ok(sim.balls[0]!.vx < 0)
})

test('placement respects the jaws, the lip and occupied spots, including after a scratch', () => {
  const game = new Practice()
  assert.equal(game.place(0, game.balls[8]!), false)
  assert.equal(game.place(0, pockets[4]!), false)
  assert.equal(game.place(0, { x: halfWidth - radius / 2, z: 0.4 }), false)
  assert.ok(game.place(0, { x: 0.61, z: 0.015 }))

  game.place(2, { x: 0, z: headSpot })
  game.aim.angle = Math.PI / 2
  game.strike(1)
  game.advance(2, silent)

  assert.equal(game.result, 'scratch')
  assert.equal(game.cue.pocket, null)
  assert.ok(canPlace(game.balls, 0, game.cue))
  assert.notEqual(game.cue.z, headSpot)
})

test('a retry restores the entire shot setup, including spin and the called pocket', () => {
  const game = new Practice()
  game.straight()
  game.call = { ball: 1, pocket: 4 }
  game.aim.top = -0.25
  const original = structuredClone(game.balls)

  game.strike(2.5)
  game.advance(9, silent)
  assert.equal(game.result, 'made')
  assert.equal(game.balls[1]!.pocket, 4)

  game.undo()
  assert.equal(game.aim.top, -0.25)
  assert.deepEqual(game.call, { ball: 1, pocket: 4 })
  assert.deepEqual(game.balls, original)
  assert.equal(game.shots, 0)

  game.call.pocket = 2
  game.strike(2.5)
  game.advance(9, silent)
  assert.equal(game.result, 'missed')
})
