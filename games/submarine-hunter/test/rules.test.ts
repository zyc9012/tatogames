import assert from 'node:assert/strict'
import { test } from 'node:test'

import { chainMines, inBlast, mineSlots, missions, salvo, Score, seekerCourse } from '../src/gameplay/rules.ts'

test('fan mines diverge, while crossing mines trade sides and alternate with delayed shots', () => {
  const fan = salvo(missions[11]!, 'boss', 9)
  const cross = salvo(missions[29]!, 'boss', 11)

  assert.ok(fan.some(s => s.vx! < 0) && fan.some(s => s.vx! > 0))

  for (const { offset, vx = 0 } of fan) assert.ok(offset * vx >= 0)
  for (const { offset, vx = 0 } of cross) assert.ok(offset * (offset + vx) < 0)

  const burst = salvo(missions[29]!, 'boss', 11, 1)

  assert.ok(!burst[0]!.delay && burst[1]!.delay! > 0 && burst[2]!.delay! > burst[1]!.delay!)
  assert.deepEqual(salvo(missions[29]!, 'boss', 11, 2), cross)
})

test('the ice flagship reserves room for every shard, even before the mines split', () => {
  const ice = missions[17]!

  assert.equal(mineSlots(salvo(ice, 'boss', 6)), 2)

  const pair = salvo(ice, 'boss', 5)
  assert.equal(mineSlots([...pair, { shot: 'mine', offset: 0 }]), 5)
  assert.ok(mineSlots(pair) <= ice.mineLimit)
})

test('the final flagship uses every earlier attack without giving them to its escorts', () => {
  const last = missions.at(-1)!
  const earlier = missions.slice(0, -1).filter(m => m.boss)
  const attacks = earlier.flatMap(m => m.boss!.attacks.map((_, i) => salvo(m, 'boss', 1, i)))
  const rotation = attacks.map((_, i) => salvo(last, 'boss', 1, i))

  assert.deepEqual(rotation, attacks)
  assert.deepEqual(salvo(last, 'boss', 1, rotation.length), rotation[0])

  for (const kind of last.fleet) {
    if (kind !== 'boss') assert.deepEqual(salvo(last, kind, 1, 3), [{ shot: 'mine', offset: 0 }])
  }
})

test('only the flagship launches seekers and its damaged salvo still covers both ends', () => {
  const mission = missions[5]!

  for (const kind of mission.fleet) {
    if (kind !== 'boss') assert.deepEqual(salvo(mission, kind, 1), [{ shot: 'mine', offset: 0 }])
  }

  assert.deepEqual(salvo(mission, 'boss', 5), [{ shot: 'seeker', offset: 0 }])

  for (const hp of [4, 2]) {
    const shots = salvo(mission, 'boss', hp)
    assert.deepEqual(shots.map(s => s.shot), ['seeker', 'mine'])
    assert.ok(shots[0]!.offset > 0 && shots[1]!.offset < 0)
  }
})

test('a seeker follows a reversal but holds its marked course for the last 0.8 seconds', () => {
  const first = seekerCourse(380, 0, 460, 1.6)

  assert.ok(first.vx > 0 && !first.locked)

  const turn = seekerCourse(400, first.vx, 328, 1.2)
  assert.ok(turn.vx < 0 && !turn.locked)

  const lock = seekerCourse(376, turn.vx, 630, 0.8)
  assert.ok(lock.locked)
  assert.equal(lock.impactX, 328)

  const late = seekerCourse(346, lock.vx, 610, 0.3)
  assert.equal(late.impactX, lock.impactX)
})

test('a distant ship can outrun a seeker in either direction and the sight shows its true range', () => {
  for (const direction of [-1, 1]) {
    const course = seekerCourse(380, 0, 380 + 320 * direction, 1)
    assert.ok(course.vx * direction > 0 && course.vx * direction < 222)
    assert.equal(course.impactX, 380 + course.vx)
  }
})

test('a charge ignites a connected chain once, even if two mines reach the same neighbor', () => {
  const a = { x: 20, y: 0 }
  const b = { x: 80, y: 0 }
  const c = { x: 40, y: 60 }
  const d = { x: 150, y: 0 }
  const distant = { x: 300, y: 0 }
  const mines = chainMines({ x: 0, y: 0 }, [distant, d, b, c, a])

  assert.deepEqual(mines, [a, b, c, d])
})

test('blasts reach a long hull at its edge but miss just outside a rounded corner', () => {
  const hull = { x: 110, y: 100, width: 130, height: 24 }
  assert.ok(inBlast({ x: 80, y: 100 }, 30, hull))
  assert.ok(!inBlast({ x: 80, y: 95 }, 30, hull))
})

test('one multi-kill earns one hit, the interception and mine bonuses, and the multi-kill bonus', () => {
  const score = new Score()
  score.shots = 2
  score.hit(500, 2, [{ kind: 'patrol', byMine: false }, { kind: 'scout', byMine: true }])

  assert.equal(score.points, 100 + 100 + 400 + 300 + 500)
  assert.equal(score.accuracy, 50)
  assert.deepEqual(score.stars, [true, false, true])

  score.shots++
  score.hit(2000, 0, [])

  assert.deepEqual(score.stars, [true, true, true])
  assert.equal(score.sunk, 2)
})

test('combo caps at five; intercepts do not extend the four-second kill window', () => {
  const score = new Score()
  const kill = [{ kind: 'patrol' as const, byMine: false }]
  for (let n = 1; n <= 6; n++) score.hit(n * 4000, 0, kill)

  assert.equal(score.combo, 5)

  score.hit(27000, 1, [])
  score.hit(28001, 0, kill)

  assert.equal(score.combo, 1)
  assert.equal(score.bestCombo, 5)
})
