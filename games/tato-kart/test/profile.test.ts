import assert from 'node:assert/strict'
import { test } from 'node:test'

import { coralBay, townHighway, type Course } from '../src/maps/index.ts'
import { Race, replayLength, type Sample } from '../src/simulation/race.ts'

function complete(course: Course, lap: number) {
  const race = new Race(course)
  race.splits.push(lap, lap * 2, lap * 3)
  race.time = lap * 3 / 1000
  const count = replayLength(course)
  const path = Array.from({ length: count }, (_, i): Sample => [Math.round(race.ms * i / (count - 1)), 0, 0])
  race.trace.splice(0, 1, ...path)
  return race
}

test('a single-track save remains playable and the new track cannot replace its ghost or fastest lap', async t => {
  const coast = complete(coralBay, 38_000)
  let raw = JSON.stringify({ sound: false, ghost: true, trace: coast.trace, bestLap: 36_000 })
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => raw,
      setItem(key: string, value: string) {
        assert.equal(key, 'tato-kart.v1')
        raw = value
      },
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })

  const { record, bestTime, profile } = await import('../src/profile.ts')
  assert.equal(profile.sound, false)
  assert.equal(bestTime(coralBay), coast.ms)
  assert.equal(bestTime(townHighway), null)

  const highway = complete(townHighway, 74_000)
  assert.deepEqual(record(highway), { previous: null, faster: true, bestLap: 74_000 })
  assert.equal(record(complete(townHighway, 80_000)).faster, false)
  assert.equal(bestTime(townHighway), highway.ms)
  const { records } = JSON.parse(raw)
  assert.deepEqual(records[coralBay.id], { bestLap: 36_000, trace: coast.trace })
  assert.deepEqual(records[townHighway.id], { bestLap: 74_000, trace: highway.trace })
})
