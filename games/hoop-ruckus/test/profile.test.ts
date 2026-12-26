import assert from 'node:assert/strict'
import { test } from 'node:test'

test('a damaged save keeps its valid settings, and only wins update the records', async t => {
  let raw = JSON.stringify({
    sound: false, team: 'deep', pick: 7, plan: 'sulk', level: 'impossible',
    records: { chill: { wins: 3, margin: 9 }, scrappy: { wins: -1, margin: 'big' }, ruthless: null },
    event: 'cup', cup: { team: 'deep', day: 40 }, cups: { chill: 2, scrappy: 'many' },
  })
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => raw,
      setItem(key: string, value: string) {
        assert.equal(key, 'hoop-ruckus.v1')
        raw = value
      },
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })
  t.mock.method(console, 'warn', () => {})

  const { profile, recordCup, recordResult } = await import('../src/profile.ts')
  assert.equal(profile.sound, false)
  assert.equal(profile.team, 'deep')
  assert.equal(profile.pick, 0)
  assert.equal(profile.plan, 'free')
  assert.equal(profile.level, 'chill')
  assert.deepEqual(profile.records.chill, { wins: 3, margin: 9 })
  assert.deepEqual(profile.records.scrappy, { wins: 0, margin: 0 })
  assert.deepEqual([profile.event, profile.cup, profile.cups], ['cup', null, { chill: 2, scrappy: 0, ruthless: 0 }])

  assert.equal(recordResult('chill', -4), false)
  assert.equal(recordResult('chill', 5), false)
  assert.equal(recordResult('chill', 12), true)
  assert.deepEqual(JSON.parse(raw).records.chill, { wins: 5, margin: 12 })
  recordCup('chill')
  assert.equal(JSON.parse(raw).cups.chill, 3)
})
