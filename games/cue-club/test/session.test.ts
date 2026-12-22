import assert from 'node:assert/strict'
import { test } from 'node:test'

test('moving the mouse down looks down by default and inverting reverses only the vertical axis', async t => {
  const browser = { localStorage: { getItem: () => null }, matchMedia: () => ({ matches: false }) }
  for (const [key, value] of Object.entries(browser)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else Reflect.deleteProperty(globalThis, key)
    })
  }

  const { Session } = await import('../src/gameplay/session.ts')
  const { profile } = await import('../src/profile.ts')
  const normal = new Session()
  const inverted = new Session()
  const start = normal.game.aim.tilt

  assert.equal(profile.invert, false)
  normal.move(20, 40, 0)
  assert.ok(normal.game.aim.tilt > start)

  profile.invert = true
  t.after(() => { profile.invert = false })
  inverted.move(20, 40, 0)
  assert.ok(inverted.game.aim.tilt < start)
  assert.equal(inverted.game.aim.angle, normal.game.aim.angle)
})
