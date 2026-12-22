import assert from 'node:assert/strict'
import { test } from 'node:test'

import { asphalt, barrier, beside, frameAt, lapLength, pads, padWidth } from '../src/course.ts'
import { laps, Race, replayAt, replayLength, wall, type Input } from '../src/race.ts'

const gas: Input = { gas: true, brake: false, steer: 0, drift: false, nitro: false }

test('the countdown holds the kart and identical driving is independent of display frequency', () => {
  function run(hz: number, drift: boolean) {
    const race = new Race()
    race.advance(3, gas)

    assert.equal(race.ms, 0)
    assert.equal(race.distance, 0)
    assert.equal(race.speed, 0)

    for (let i = 0; i < 6 * hz; i++) {
      const turning = i >= 3 * hz && i < 4 * hz
      race.advance(1 / hz, { ...gas, steer: turning ? 1 : 0, drift: drift && turning })
    }

    return [race.ms, race.speed, race.distance, race.offset, race.charge, race.trace]
  }

  for (const drift of [false, true]) {
    const slow = run(30, drift)
    assert.equal(slow[0], 6000)
    assert.deepEqual(run(144, drift), slow)
  }
})

test('the first bend turns the road, not the unsteered kart or its camera', () => {
  const race = new Race()
  race.advance(3, gas)

  for (let i = 0; i < 600 && !race.impact; i++) {
    race.advance(1 / 120, gas)
    if (race.impact) break

    const road = frameAt(race.distance)
    const position = beside(road, race.offset)
    assert.ok(Math.abs(position.x) < 0.001)
    assert.ok(Math.abs(road.angle + race.yaw) < 1e-8)
    assert.ok(Math.abs(race.cameraAngle) < 1e-8)
  }

  assert.ok(race.impact > 0 && race.offset < -asphalt)
  assert.ok(frameAt(race.distance).angle > 0.4)

  race.advance(5, gas)
  assert.ok(Math.abs(race.facing) < 1e-8)
  race.advance(1.4, { ...gas, steer: 1 })
  assert.ok(Math.abs(race.offset) < asphalt)
})

test('releasing the wheel keeps the chosen line instead of aligning with the road', () => {
  const race = new Race()
  race.advance(4, gas)
  race.advance(0.15, { ...gas, steer: 1 })
  race.advance(0.4, gas)
  const direction = frameAt(race.distance).angle + race.yaw
  const start = beside(frameAt(race.distance), race.offset)
  assert.ok(direction > 0.1)

  race.advance(0.45, gas)
  const end = beside(frameAt(race.distance), race.offset)
  const travel = Math.atan2(end.x - start.x, start.z - end.z)
  assert.ok(Math.abs(travel - direction) < 0.001)
  assert.ok(Math.abs(race.cameraAngle - direction) < 0.001)
})

test('steering through a drift charges nitro, which spends one full tank', () => {
  const race = new Race()
  race.advance(4.5, { ...gas, drift: true })
  assert.equal(race.charge, 0)

  race.advance(0.35, { ...gas, steer: 1, drift: true })
  assert.ok(race.offset > 0 && race.charge > 0)
  assert.ok(race.facing > race.heading && race.heading > 0)

  const boost = { ...gas, nitro: true }
  race.advance(0.1, boost)
  assert.equal(race.boost, 0)

  race.charge = 1
  const speed = race.speed
  race.advance(0.2, boost)
  assert.equal(race.impact, 0)
  assert.equal(race.charge, 0)
  assert.ok(race.speed > speed && race.boost > 0)

  race.advance(2, { ...gas, gas: false, brake: true })
  assert.equal(race.boost, 0)
  assert.equal(race.speed, 0)
})

const rightDrift = { ...gas, steer: 1, drift: true }

function flyingStart() {
  const race = new Race()
  race.time = 0
  race.speed = 42
  race.offset = -4
  return race
}

test('a short tap flicks the nose, banks a little nitro and costs less speed than a sustained drift', () => {
  const tap = flyingStart()
  const ordinary = flyingStart()
  const held = flyingStart()
  tap.advance(0.08, rightDrift)
  tap.advance(0.22, gas)
  ordinary.advance(0.08, { ...gas, steer: 1 })
  ordinary.advance(0.22, gas)
  held.advance(0.3, rightDrift)

  assert.ok(tap.charge >= 0.03 && tap.charge <= 0.08)
  assert.ok(tap.facing > ordinary.facing && tap.facing < held.facing)
  assert.ok(ordinary.speed - tap.speed < 1 && held.speed < tap.speed)
  assert.ok(Math.abs(tap.facing - tap.heading) < 0.01)
  assert.equal(ordinary.charge, 0)
  assert.ok(held.charge > tap.charge)
})

test('a full drift carries through Shift release; a countersteer tap settles it without drifting the other way', () => {
  const coast = flyingStart()
  const counter = flyingStart()
  for (const race of [coast, counter]) {
    race.advance(0.35, rightDrift)
    race.advance(0.1, { ...gas, steer: 1 })
    const slip = race.facing - race.heading
    assert.ok(slip > Math.PI / 12 && slip < Math.PI / 5)
  }

  const charge = counter.charge
  counter.advance(0.05, { ...gas, steer: -1 })
  counter.advance(0.1, gas)
  coast.advance(0.15, gas)
  assert.ok(coast.facing - coast.heading > 0.08)
  assert.ok(Math.abs(counter.facing - counter.heading) < 0.03)
  assert.ok(counter.heading > 0 && counter.heading < coast.heading)
  assert.equal(counter.charge, charge)
})

test('cutting needs a fresh drift press, straightens faster than countersteering and allows a new drift', () => {
  const cut = flyingStart()
  const counter = flyingStart()
  for (const race of [cut, counter]) race.advance(0.32, rightDrift)
  cut.advance(0.025, { ...gas, steer: 1 })
  counter.advance(0.025, rightDrift)

  const leftDrift = { ...rightDrift, steer: -1 }
  cut.advance(0.075, leftDrift)
  counter.advance(0.075, leftDrift)
  assert.ok(Math.abs(cut.facing - cut.heading) < 0.015)
  assert.ok(counter.facing - counter.heading > 0.04)

  const charge = cut.charge
  cut.advance(0.025, gas)
  cut.advance(0.1, rightDrift)
  assert.ok(cut.charge > charge && cut.facing > cut.heading)
})

test('a cut tolerates either key arriving first but holding the chord does not restart the drift', () => {
  for (const first of [rightDrift, { ...gas, steer: -1 }]) {
    const race = flyingStart()
    race.advance(0.3, rightDrift)
    race.advance(0.04, { ...gas, steer: 1 })
    race.advance(0.03, first)
    const charge = race.charge
    race.advance(0.09, { ...rightDrift, steer: -1 })
    assert.equal(race.drift.cue, 'cut')
    assert.ok(Math.abs(race.facing - race.heading) < 0.02)

    race.advance(0.18, { ...rightDrift, steer: -1 })
    assert.equal(race.charge, charge)
    assert.equal(race.slide, 0)
  }
})

test('braking or leaving the road interrupts a slide and blocks further charge', () => {
  for (const brake of [false, true]) {
    const race = flyingStart()
    race.advance(0.25, rightDrift)
    const charge = race.charge
    if (!brake) race.offset = asphalt + 0.1
    race.advance(0.16, { ...rightDrift, brake })
    assert.ok(charge > 0)
    assert.equal(race.charge, charge)
    assert.equal(race.slide, 0)
  }
})

test('the tick that crosses onto the shoulder ends the drift without credit for sliding off track', () => {
  const race = flyingStart()
  race.advance(0.3, rightDrift)
  const charge = race.charge
  race.offset = asphalt - 0.01
  race.advance(1 / 120, rightDrift)
  assert.ok(race.offset > asphalt)
  assert.equal(race.slide, 0)
  assert.equal(race.charge, charge)
})

test('crossing a pad on the racing line gives a free boost but missing it does not', () => {
  const pad = pads[0]!

  function cross(offset: number) {
    const race = new Race()
    race.offset = offset
    race.advance(5.6, gas)
    assert.ok(race.distance > pad.at)
    return race
  }

  const hit = cross(pad.offset)
  const miss = cross(pad.offset + padWidth / 2 + 0.5)

  assert.ok(hit.boost > 0 && hit.speed > miss.speed)
  assert.equal(miss.boost, 0)
})

test('a guardrail hit costs speed and directs the kart back in bounds', () => {
  const race = new Race()
  race.advance(5, gas)
  const speed = race.speed

  for (let i = 0; i < 240 && !race.impact; i++) race.advance(1 / 120, { ...gas, steer: -1 })

  assert.ok(race.impact > 0 && race.speed < speed)
  assert.ok(race.offset < -asphalt && race.offset >= -wall)
  assert.ok(race.heading > 0)
  assert.equal(race.boost, 0)
})

test('a glancing scrape carries more speed than a steep hit and neither turns the nose', () => {
  function hit(angle: number) {
    const race = new Race()
    race.time = 0
    race.speed = 40
    race.heading = race.facing = race.cameraAngle = angle
    race.offset = asphalt

    for (let i = 0; i < 120 && !race.impact; i++) race.advance(1 / 120, gas)
    assert.ok(race.impact > 0 && race.heading < 0)
    assert.equal(race.facing, angle)
    assert.equal(race.cameraAngle, angle)
    const bumper = race.offset + 1.15 * Math.cos(angle) + 1.7 * Math.sin(angle)
    assert.ok(bumper <= barrier)
    return race.speed
  }

  assert.ok(hit(0.15) > hit(1.1))
})

test('driving back across the start line and retracing the straight does not add ghost samples or laps', () => {
  const race = new Race()
  race.advance(4.5, gas)
  const before = race.trace.slice()
  race.facing = race.heading = Math.PI
  race.advance(1.2, gas)
  assert.ok(race.distance < 0 && race.lapDistance > lapLength - 30)

  race.facing = race.heading = 0
  race.advance(0.75, gas)
  assert.ok(race.distance > 0)
  assert.deepEqual(race.trace, before)
  assert.equal(race.splits.length, 0)
  race.advance(0.3, gas)
  assert.ok(race.trace.length > before.length)
})

test('the ghost comparison stays level through acceleration and reports a delayed start', () => {
  const best = new Race()
  best.advance(6, gas)

  const same = new Race()
  const delayed = new Race()
  delayed.advance(4, { ...gas, gas: false })
  same.advance(3, gas)

  for (let i = 0; i < 30; i++) {
    same.advance(0.1, gas)
    delayed.advance(0.1, gas)

    assert.equal(same.gap(best.trace), 0)
    if (delayed.distance >= 3) assert.equal(delayed.gap(best.trace), 1000)
  }
})

test('three full circuits yield consistent splits and a bounded ghost that stops at the finish', () => {
  const race = new Race()
  race.advance(12, { ...gas, gas: false })
  assert.equal(race.trace.length, 1)

  // Drive a conservative line with the same digital inputs as a player.
  for (let i = 0; i < 240 * 30 && !race.finished; i++) {
    const road = frameAt(race.distance)
    const here = beside(road, race.offset)
    const target = frameAt(race.distance + 12)
    const angle = Math.atan2(target.x - here.x, here.z - target.z)
    const error = Math.sin(angle - (road.angle + race.yaw))
    race.advance(1 / 30, { ...gas, steer: Math.abs(error) < 0.02 ? 0 : Math.sign(error), brake: race.speed > 26 })
  }

  assert.ok(race.finished)
  assert.equal(race.splits.length, 3)
  assert.equal(race.distance, laps * lapLength)
  assert.deepEqual(frameAt(race.distance), frameAt(0))
  assert.equal(race.lapTimes.reduce((sum, t) => sum + t, 0), race.ms)

  assert.equal(race.trace.length, replayLength)
  assert.ok(race.trace.every(([time], i) => !i || time > race.trace[i - 1]![0]))
  assert.equal(replayAt(race.trace, race.splits[0]!).distance, lapLength)
  assert.equal(replayAt(race.trace, race.ms + 1000).distance, race.distance)
  assert.equal(race.gap(race.trace), 0)

  const finish = race.ms
  race.advance(1, gas)
  assert.equal(race.ms, finish)
})
