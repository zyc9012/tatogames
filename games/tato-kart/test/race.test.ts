import assert from 'node:assert/strict'
import { test } from 'node:test'

import { asphalt, frameAt, lapLength, pads, padWidth } from '../src/course.ts'
import { laps, Race, replayAt, replayLength, wall, type Input } from '../src/race.ts'

const gas: Input = { gas: true, brake: false, steer: 0, drift: false, nitro: false }

test('the countdown holds the kart and identical driving is independent of display frequency', () => {
  function run(hz: number) {
    const race = new Race()
    race.advance(3, gas)

    assert.equal(race.ms, 0)
    assert.equal(race.distance, 0)
    assert.equal(race.speed, 0)

    for (let i = 0; i < 6 * hz; i++) {
      race.advance(1 / hz, { ...gas, steer: i >= 3 * hz && i < 4 * hz ? 1 : 0 })
    }

    return [race.ms, race.speed, race.distance, race.offset, race.trace]
  }

  const slow = run(30)
  assert.equal(slow[0], 6000)
  assert.deepEqual(run(144), slow)
})

test('steering through a drift charges nitro, which spends one full tank', () => {
  const race = new Race()
  race.advance(4.5, { ...gas, drift: true })
  assert.equal(race.charge, 0)

  race.advance(0.45, { ...gas, steer: 1, drift: true })
  assert.ok(race.offset > 0 && race.charge > 0)

  const boost = { ...gas, nitro: true }
  race.advance(0.1, boost)
  assert.equal(race.boost, 0)

  race.charge = 1
  const speed = race.speed
  race.advance(0.2, boost)
  assert.equal(race.charge, 0)
  assert.ok(race.speed > speed && race.boost > 0)

  race.advance(2, { ...gas, gas: false, brake: true })
  assert.equal(race.boost, 0)
  assert.equal(race.speed, 0)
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

  race.advance(240, gas)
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
