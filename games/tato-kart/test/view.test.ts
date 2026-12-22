import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'

import { frameAt, locate } from '../src/course.ts'
import { Race } from '../src/race.ts'
import { SkidMarks } from '../src/skids.ts'

const gas = { gas: true, steer: 0, drift: false, brake: false, nitro: false }

test('the driver leans into steering and responds to acceleration rather than a held pedal', () => {
  const normal = new Race()
  const launch = new Race()
  normal.advance(3.3, gas)
  launch.advance(3, { ...gas, gas: false })
  launch.advance(0.3, gas)
  assert.ok(launch.accelerationEffect > normal.accelerationEffect && normal.accelerationEffect > 0)

  for (const steer of [-1, 1]) {
    const race = new Race()
    race.advance(3.2, { ...gas, gas: false, steer })
    assert.equal(race.turnEffect, 0)

    race.speed = 47
    race.advance(0.2, { ...gas, steer })
    assert.ok(race.turnEffect * steer > 0.9)
    assert.equal(race.accelerationEffect, 0)
    race.advance(0.3, { ...gas, gas: false })
    assert.ok(Math.abs(race.turnEffect) < 0.01)
  }
})

test('tread follows slip over a slope and never connects two separate drifts', () => {
  const race = new Race()
  race.time = 0
  race.distance = 265
  race.offset = -1
  race.speed = 31
  race.facing = race.heading = frameAt(race.distance).angle
  const marks = new SkidMarks()
  const { geometry } = marks.mesh
  marks.follow(race)

  race.advance(0.12, { ...gas, steer: 1 })
  marks.update(race.time)
  assert.equal(marks.mesh.visible, false)

  race.advance(0.25, { ...gas, steer: 1, drift: true })
  marks.update(race.time)
  assert.ok(marks.mesh.visible)
  const atRelease = geometry.drawRange.count
  race.advance(0.08, gas)
  marks.update(race.time)
  const atBrake = geometry.drawRange.count
  assert.ok(atBrake > atRelease)

  race.advance(0.3, { ...gas, brake: true })
  marks.update(race.time)
  assert.equal(geometry.drawRange.count, atBrake)
  race.advance(0.2, { ...gas, steer: -1, drift: true })
  marks.update(race.time)
  assert.ok(geometry.drawRange.count > atBrake)

  const point = (i: number) => new Vector3().fromBufferAttribute(geometry.getAttribute('position'), geometry.index!.getX(i))
  for (let i = 0; i < geometry.drawRange.count; i++) {
    const p = point(i)
    const height = p.y - locate(p.x, p.z, race.distance).frame.y
    assert.ok(height > 0 && height < 0.05)
    // One triangle can't span the two wheels or the stretch of road between slides.
    assert.ok(p.distanceTo(point(i % 3 === 2 ? i - 2 : i + 1)) < 1)
  }

  marks.update(race.time + 7)
  assert.equal(marks.mesh.visible, false)
})
