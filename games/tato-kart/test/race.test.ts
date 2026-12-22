import assert from 'node:assert/strict'
import { test } from 'node:test'

import { beside, padWidth } from '../src/maps/course.ts'
import { coralBay, courses, townHighway, type Course } from '../src/maps/index.ts'
import { laps, maxOffset, Race, replayAt, replayLength, type Input } from '../src/simulation/race.ts'

const { barrier, frameAt, lapLength, pads } = coralBay
const wall = maxOffset(coralBay)
const gas: Input = { gas: true, brake: false, steer: 0, drift: false, nitro: false }
const idle = { ...gas, gas: false }
const boost = { ...gas, nitro: true }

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

test('only a fresh throttle press from 80 ms before to 150 ms after GO earns a launch', () => {
  function start(offset: number) {
    const race = new Race()
    race.advance(3 + offset, idle)
    if (offset < 0) {
      race.advance(-offset, gas)
      assert.equal(race.distance, 0)
      assert.equal(race.speed, 0)
    }
    race.advance(0.4 - Math.max(0, offset), gas)
    return race
  }

  const held = new Race()
  held.advance(3.4, gas)
  assert.equal(start(-0.081).speed, held.speed)
  assert.equal(start(0.151).boost, 0)
  assert.ok(start(0.15).boost > 0)
  const launch = start(-0.08)
  assert.ok(launch.speed > held.speed && launch.speed === start(0).speed)
  launch.advance(0.4, gas)
  assert.equal(launch.boost, 0)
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

  assert.ok(race.impact > 0 && race.offset < -8)
  assert.ok(frameAt(race.distance).angle > 0.4)

  race.advance(5, gas)
  assert.ok(Math.abs(race.facing) < 1e-8)
  race.advance(1.4, { ...gas, steer: 1 })
  assert.ok(Math.abs(race.offset) < 8)
})

test('a 150 ms steering pulse sets a seven-degree heading that holds on release', () => {
  const race = new Race()
  race.advance(4, gas)
  race.advance(0.15, { ...gas, steer: 1 })
  race.advance(0.4, gas)
  const direction = frameAt(race.distance).angle + race.yaw
  const start = beside(frameAt(race.distance), race.offset)
  assert.ok(Math.abs(direction * 180 / Math.PI - 7) < 0.05)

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

  race.advance(0.1, boost)
  assert.equal(race.boost, 0)

  race.advance(1 / 120, gas)
  race.charge = 1.25
  const speed = race.speed
  race.advance(1 / 120, boost)
  const refill = race.charge
  assert.ok(refill > 0.25 && refill < 0.26)
  race.advance(0.2 - 1 / 120, boost)
  assert.equal(race.impact, 0)
  assert.ok(race.charge > refill)
  assert.ok(race.speed > speed && race.boost > 0)

  race.advance(2.4, { ...idle, brake: true })
  assert.equal(race.boost, 0)
  assert.equal(race.speed, 0)
})

const rightDrift = { ...gas, steer: 1, drift: true }
const leftDrift = { ...rightDrift, steer: -1 }

function flyingStart() {
  const race = new Race()
  race.time = 0
  race.speed = 42
  race.offset = -4
  return race
}

test('nitro banks two tanks and a held button never spends the next one, even over a pad', () => {
  const banking = flyingStart()
  banking.charge = 1.98
  banking.advance(0.3, rightDrift)
  assert.equal(banking.charge, 2)

  const race = new Race()
  race.advance(3, gas)
  race.charge = 2
  race.advance(2.4, boost)
  assert.ok(race.distance > pads[0]!.at)
  assert.equal(race.boost, 0)
  assert.equal(race.tanks, 1)
  assert.ok(race.speed * 3.6 <= 245)

  race.advance(0.05, boost)
  assert.equal(race.tanks, 1)
  race.advance(0.05, gas)
  race.advance(0.05, boost)
  assert.equal(race.tanks, 0)
  assert.ok(race.nitro > 0)
})

function enterBend(flick = 0, delay = 0.15, throttle = gas) {
  const race = flyingStart()
  // This right-hander has room for both pulses without touching a pad or rail.
  race.distance = 783
  race.offset = -1
  race.speed = 28
  race.facing = race.heading = race.cameraAngle = frameAt(race.distance).angle
  if (flick) {
    race.advance(0.075, { ...throttle, drift: true, steer: flick })
    race.advance(delay, throttle)
  }

  race.advance(19 / 120, { ...throttle, drift: true, steer: 1 })
  race.advance(0.1, throttle)
  assert.ok(race.slide > 0 && !race.jets.available)
  return race
}

function driftExit(flick = 0, delay = 0.15, throttle = gas) {
  const race = enterBend(flick, delay, throttle)
  for (let i = 0; i < 120 && race.drift.side; i++) race.advance(1 / 120, { ...throttle, steer: -1 })
  assert.ok(!race.drift.side && !race.impact && Math.abs(race.offset) < wall)
  return race
}

test('unused pressure bleeds off, needs a fresh pedal press and vents on braking', () => {
  const held = driftExit()
  const pressure = held.jets.pressure
  held.advance(0.2, gas)
  assert.ok(held.jets.pressure < pressure && held.jets.available === 1)
  assert.equal(held.boost, 0)

  for (const delay of [0.2, 0.6]) {
    const race = driftExit()
    race.advance(delay, idle)
    const speed = race.speed
    race.advance(0.05, gas)
    assert.equal(race.jets.kind, delay === 0.2 ? 'mini' : null)
    if (race.jets.kind) assert.ok(race.speed > speed + 1)
  }

  const braked = driftExit()
  braked.advance(0.02, { ...idle, brake: true })
  braked.advance(0.05, gas)
  assert.equal(braked.boost, 0)
})

test('a tap just before grip waits for the exit, and overcorrecting forfeits the boost', () => {
  const race = enterBend()
  const remaining = driftExit().time - race.time
  race.advance(remaining - 0.12, { ...gas, steer: -1 })
  race.advance(0.08, { ...idle, steer: -1 })
  race.advance(1 / 120, { ...gas, steer: -1 })
  assert.ok(race.slide > 0 && !race.boost)
  race.advance(0.08, { ...gas, steer: -1 })
  assert.equal(race.jets.kind, 'mini')

  const overshoot = enterBend()
  overshoot.advance(31 / 120, leftDrift)
  assert.ok(overshoot.facing < overshoot.heading)
  overshoot.advance(0.1, gas)
  assert.ok(!overshoot.drift.side && !overshoot.impact && Math.abs(overshoot.offset) < wall)
  assert.equal(overshoot.jets.available, 0)
})

test('reloading the tires in either direction can build two jets, but a key bounce cannot', () => {
  assert.equal(driftExit().jets.available, 1)
  assert.equal(driftExit(1, 1 / 120).jets.available, 1)
  assert.equal(driftExit(1, 0.5).jets.available, 1)
  assert.equal(driftExit(-1).jets.available, 2)
  assert.equal(driftExit(1).jets.available, 2)

  const before = driftExit(1, 41 / 120)
  const after = driftExit(1, 42 / 120)
  assert.ok(Math.abs(after.jets.pressure - before.jets.pressure) < 0.03)
})

test('lifting ends a pulse immediately and another tap spends pressure for a fresh duration', () => {
  const race = driftExit(1)
  race.advance(0.05, idle)
  race.advance(0.05, gas)
  assert.equal(race.jets.available, 1)
  assert.ok(Math.abs(race.boost - 0.5) < 1e-8)

  race.advance(0, idle)
  assert.equal(race.boost, 0)
  race.advance(0, gas)
  assert.equal(race.jets.available, 0)
  assert.ok(Math.abs(race.boost - 0.55) < 1e-8)
  race.advance(0.55, gas)
  assert.equal(race.boost, 0)
  assert.equal(race.impact, 0)
})

test('touch auto-throttle drives normally until the jet button is tapped', () => {
  const touch = { ...idle, autoThrottle: true }
  const race = new Race()
  race.advance(3.3, touch)
  assert.ok(race.speed > 0 && !race.boost)

  const exit = driftExit(0, 0, touch)
  exit.advance(0.1, touch)
  assert.equal(exit.boost, 0)
  exit.advance(0.05, { ...touch, gas: true })
  assert.equal(exit.jets.kind, 'mini')
  exit.advance(0.2, touch)
  assert.ok(exit.boost > 0)
})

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
  assert.equal(tap.jets.available, 0)
  assert.equal(ordinary.charge, 0)
  assert.ok(held.charge > tap.charge)
})

test('a controlled slide earns more nitro per speed lost than jitter or a deep slide', () => {
  const straight = flyingStart()
  straight.advance(0.4, gas)

  function efficiency(ticks: number) {
    const race = flyingStart()
    race.advance(ticks / 120, rightDrift)
    race.advance((48 - ticks) / 120, gas)
    assert.ok(race.speed < straight.speed && !race.impact && Math.abs(race.offset) < wall)
    return race.charge / (straight.speed - race.speed)
  }

  const shallow = efficiency(9)
  assert.ok(shallow > efficiency(2) && shallow > efficiency(24))
})

test('steering before the same short press builds a sustained slide that keeps turning and charging after release', () => {
  const tap = flyingStart()
  const loaded = flyingStart()
  tap.advance(1 / 6, gas)
  loaded.advance(1 / 6, { ...gas, steer: 1 })
  const before = loaded.facing
  loaded.advance(0.1, rightDrift)
  const onRelease = loaded.facing
  const charge = loaded.charge
  loaded.advance(0.3, gas)
  tap.advance(0.1, rightDrift)
  tap.advance(0.3, gas)

  assert.ok(loaded.facing - onRelease > 0.2)
  assert.ok(loaded.facing - before > 2 * tap.facing)
  assert.ok(loaded.charge > charge && loaded.charge > tap.charge)
  assert.ok(loaded.speed < tap.speed && loaded.facing - loaded.heading > 0.2)
})

test('releasing Shift after a flick does not suppress a held steering input', () => {
  const tap = flyingStart()
  const normal = flyingStart()
  const right = { ...gas, steer: 1 }
  tap.advance(0.1, rightDrift)
  tap.advance(0.32, right)
  normal.advance(0.42, right)

  assert.equal(tap.slide, 0)
  assert.ok(tap.facing >= normal.facing)
})

test('a light counter adjusts a full drift without forcing it to end', () => {
  function correct(duration: number) {
    const race = flyingStart()
    race.advance(0.35, rightDrift)
    race.advance(0.1, { ...gas, steer: 1 })
    assert.ok(race.facing - race.heading > Math.PI / 12)
    race.advance(duration, { ...gas, steer: -1 })
    race.advance(0.2 - duration, gas)
    return race
  }

  const coast = correct(0)
  const tap = correct(0.05)
  const held = correct(0.2)
  assert.ok(coast.slide > tap.slide && tap.slide > held.slide && held.slide > 0)
  assert.ok(coast.facing > tap.facing && tap.facing > held.facing)
})

test('opposite steering with the rear brake held can pull the nose through neutral', () => {
  const reverse = flyingStart()
  const neutral = flyingStart()
  for (const race of [reverse, neutral]) race.advance(0.3, rightDrift)
  const before = reverse.facing

  reverse.advance(0.3, leftDrift)
  neutral.advance(0.3, { ...gas, drift: true })
  assert.ok(reverse.facing < before && neutral.facing > before)
  assert.ok(reverse.slide > 0 && reverse.slide < neutral.slide)

  reverse.advance(0.12, leftDrift)
  assert.ok(reverse.slide < 0 && reverse.drift.side < 0)
})

function sweepingTurn() {
  const race = flyingStart()
  race.distance = 265
  race.facing = race.heading = race.cameraAngle = frameAt(race.distance).angle
  race.advance(0.3, rightDrift)
  return race
}

test('rear grip returns progressively instead of unlocking a cut at 600 ms', () => {
  function remainingSlip(ticks: number) {
    const race = sweepingTurn()
    race.advance(ticks / 120, gas)
    race.advance(0.2, leftDrift)
    assert.ok(!race.impact && Math.abs(race.offset) < wall)
    return race.facing - race.heading
  }

  const before = remainingSlip(35)
  const after = remainingSlip(36)
  assert.ok(remainingSlip(6) > before && before > after && after > remainingSlip(48))
  assert.ok(before - after < Math.PI / 180)
})

test('unloading in either key order can straighten the kart for a jet and immediate re-entry', () => {
  for (const first of [rightDrift, { ...gas, steer: -1 }]) {
    const race = sweepingTurn()
    race.advance(0.32, gas)
    race.advance(1 / 30, first)
    race.advance(27 / 120, leftDrift)
    race.advance(0.1, gas)
    assert.equal(race.drift.cue, 'cut')
    assert.equal(race.jets.available, 1)
    assert.ok(Math.abs(race.facing - race.heading) < 0.06)
    assert.equal(race.slide, 0)

    const charge = race.charge
    race.advance(0.12, rightDrift)
    assert.ok(race.charge > charge && race.facing > race.heading)
  }
})

test('braking or contacting the rail interrupts a slide and blocks further charge', () => {
  for (const brake of [false, true]) {
    const race = flyingStart()
    race.advance(0.25, rightDrift)
    const charge = race.charge
    if (!brake) race.offset = wall
    race.advance(0.16, { ...rightDrift, brake })
    assert.ok(charge > 0)
    assert.equal(race.charge, charge)
    assert.equal(race.slide, 0)
  }
})

test('driving and sliding near either rail cost no more speed or charge than at the center', () => {
  function drive(offset: number) {
    const race = flyingStart()
    race.offset = offset
    race.advance(0.23, gas)
    race.advance(0.18, offset < 0 ? rightDrift : leftDrift)
    assert.ok(!race.impact && race.charge > 0)
    return [race.speed, race.charge, Math.abs(race.slide)]
  }

  const center = drive(0)
  assert.deepEqual(drive(8), center)
  assert.deepEqual(drive(-8), center)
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

test('pads trigger while coasting and keep their own time when lifting cancels nitro', () => {
  for (const crossing of [idle, boost]) {
    const race = flyingStart()
    race.charge = 1
    race.offset = 0
    race.distance = pads[0]!.at - 0.1
    race.advance(1 / 120, crossing)
    assert.equal(race.nitro > 0, crossing === boost)

    const speed = race.speed
    race.advance(0, idle)
    assert.equal(race.nitro, 0)
    assert.equal(race.boost, 0.76)
    race.advance(0.75, idle)
    assert.ok(race.speed > speed && race.boost > 0)
    race.advance(0.02, idle)
    assert.equal(race.boost, 0)
  }
})

test('hits cost speed but do not cut or extend any active boost', () => {
  const launch = new Race()
  launch.advance(3, idle)
  launch.advance(0.4, gas)
  const pad = new Race()
  pad.advance(5.5, gas)
  const nitro = flyingStart()
  nitro.charge = 1
  nitro.advance(0.1, boost)
  const mini = driftExit()
  mini.advance(0.05, idle)
  mini.advance(0.05, gas)

  for (const race of [launch, pad, nitro, mini]) {
    const remaining = race.boost
    assert.ok(remaining > 0.3)
    const angle = frameAt(race.distance).angle
    race.facing = race.heading = angle - 0.7
    race.offset = -8.2
    const approachSpeed = race.speed
    race.advance(2 / 120, gas)
    assert.ok(race.impact > 0 && race.speed < approachSpeed * 0.9)
    assert.ok(race.offset >= -wall && race.heading > race.facing)

    const reboundSpeed = race.speed
    race.advance(10 / 120, gas)
    assert.ok(race.speed > reboundSpeed)
    assert.ok(Math.abs(race.boost - (remaining - 0.1)) < 1e-8)

    race.advance(0, idle)
    assert.equal(race.boost > 0, race === pad)
  }
})

test('a glancing scrape carries more speed than a steep hit and neither turns the nose', () => {
  function hit(angle: number) {
    const race = new Race()
    race.time = 0
    race.speed = 40
    race.heading = race.facing = race.cameraAngle = angle
    race.offset = 7.5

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

test('the highway starts westbound and allows driving well beyond the coastal rail', () => {
  const highway = new Race(townHighway)
  const coast = new Race(coralBay)
  highway.offset = coast.offset = 16
  highway.advance(4.5, gas)
  coast.advance(4.5, gas)
  const p = beside(townHighway.frameAt(highway.distance), highway.offset)
  const start = townHighway.frameAt(0)
  assert.ok(p.x < start.x && Math.abs(p.z - start.z + 16) < 0.001)
  assert.ok(Math.abs(highway.offset - 16) < 0.001 && Math.abs(coast.offset) <= wall)
  assert.equal(highway.cameraAngle, start.angle)
  assert.ok(Math.abs(highway.yaw) < 1e-9)
})

function checkRace(course: Course) {
  const { frameAt, lapLength } = course
  const race = new Race(course)
  race.advance(12, { ...gas, gas: false })
  assert.equal(race.trace.length, 1)

  // Drive a conservative line with the same digital inputs as a player.
  const deadline = laps * lapLength / 20
  for (let i = 0; i < deadline * 30 && !race.finished; i++) {
    const road = frameAt(race.distance)
    const here = beside(road, race.offset)
    const target = frameAt(race.distance + 12)
    const angle = Math.atan2(target.x - here.x, here.z - target.z)
    const error = Math.sin(angle - (road.angle + race.yaw))
    race.advance(1 / 30, { ...gas, steer: Math.abs(error) < 0.02 ? 0 : Math.sign(error), brake: race.speed > 26 })
    assert.equal(race.impact, 0)
  }

  assert.ok(race.finished)
  assert.equal(race.splits.length, 3)
  assert.equal(race.distance, laps * lapLength)
  assert.deepEqual(frameAt(race.distance), frameAt(0))
  assert.equal(race.lapTimes.reduce((sum, t) => sum + t, 0), race.ms)

  assert.equal(race.trace.length, replayLength(course))
  assert.ok(race.trace.every(([time], i) => !i || time > race.trace[i - 1]![0]))
  assert.equal(replayAt(race.trace, race.splits[0]!).distance, lapLength)
  assert.equal(replayAt(race.trace, race.ms + 1000).distance, race.distance)
  assert.equal(race.gap(race.trace), 0)

  const finish = race.ms
  race.advance(1, gas)
  assert.equal(race.ms, finish)
}

for (const course of courses) {
  test(`${course.name.en}: three laps produce consistent splits and a bounded ghost`, () => checkRace(course))
}
