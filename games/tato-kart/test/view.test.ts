import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'

import { coralBay } from '../src/maps/index.ts'
import { buildKart, poseDriver } from '../src/render/kart.ts'
import { SkidMarks } from '../src/render/skids.ts'
import { Race } from '../src/simulation/race.ts'

const { frameAt, locate } = coralBay
const gas = { gas: true, steer: 0, drift: false, brake: false, nitro: false }

test('the head eases between turn lean and a steady boost pose, even at top speed', () => {
  const { head } = buildKart()
  const race = new Race()
  race.advance(3, { ...gas, gas: false })
  race.advance(0.3, { ...gas, steer: 1 })
  poseDriver(head, race)
  const pitch = head.rotation.x
  assert.ok(pitch > 0 && head.rotation.z === 0)

  for (const steer of [-1, 1]) {
    const cruise = new Race()
    cruise.time = 1
    cruise.charge = 1
    cruise.speed = 32
    cruise.advance(0.18, { ...gas, steer })
    poseDriver(head, cruise)
    const bank = head.rotation.z
    assert.ok(bank * steer < 0)

    cruise.advance(0.075, { ...gas, steer, nitro: true })
    poseDriver(head, cruise)
    assert.ok(head.rotation.x > 0 && head.rotation.x < pitch)
    assert.ok(head.rotation.z * steer < 0 && Math.abs(head.rotation.z) < Math.abs(bank))

    cruise.speed = 245 / 3.6
    cruise.advance(0.125, { ...gas, steer })
    poseDriver(head, cruise)
    assert.equal(head.rotation.x, pitch)
    assert.equal(head.rotation.z, 0)

    const lifted = { ...gas, gas: false, steer }
    cruise.advance(0, lifted)
    poseDriver(head, cruise)
    assert.equal(head.rotation.x, pitch)
    cruise.advance(0.075, lifted)
    poseDriver(head, cruise)
    assert.ok(head.rotation.x > 0 && head.rotation.x < pitch)
    assert.ok(head.rotation.z * steer < 0)

    cruise.advance(0.1, lifted)
    poseDriver(head, cruise)
    assert.equal(head.rotation.x, 0)
    assert.ok(head.rotation.z * steer < 0)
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

test('tire spray animates away from the contact after release and fades before the tread', () => {
  const race = new Race()
  const marks = new SkidMarks()
  marks.follow(race)
  race.advance(4.6, gas)
  race.advance(0.25, { ...gas, drift: true, steer: 1 })
  const tint = 0x58eaff
  marks.update(race.time, tint)
  assert.ok(marks.sparks.visible)

  const points = marks.sparks.geometry.getAttribute('position')
  for (let i = 0; i < marks.sparks.geometry.drawRange.count; i += 3) {
    const ground = locate(points.getX(i), points.getZ(i), race.distance).frame.y
    assert.ok(Math.abs(points.getY(i) - ground) < 0.05)
    assert.ok(points.getY(i + 2) - points.getY(i) < 0.25)
  }

  const before = points.array.slice()
  const version = points.version
  marks.update(race.time, tint)
  assert.deepEqual(points.array, before)

  race.advance(0.04, { ...gas, brake: true })
  assert.equal(race.slide, 0)
  marks.update(race.time, tint)
  assert.ok(marks.sparks.visible && points.version > version)
  assert.notDeepEqual(points.array, before)
  marks.update(race.time)
  assert.ok(!marks.sparks.visible && marks.mesh.visible)

  race.advance(0.15, gas)
  marks.update(race.time, tint)
  assert.ok(!marks.sparks.visible && marks.mesh.visible)
})
