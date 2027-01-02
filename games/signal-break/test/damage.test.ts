import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Damageable } from '../src/simulation/damage.ts'
import { ak47, m4a4 } from '../src/simulation/firearm.ts'

test('unprotected hit zones only report health actually lost', () => {
  const target = new Damageable()
  assert.equal(target.takeHit('body', m4a4).damage, 35)
  assert.equal(target.takeHit('legs', m4a4).damage, 25)
  assert.deepEqual(target.takeHit('head', m4a4), { zone: 'head', damage: 40, absorbed: 0, health: 0, armor: 0 })
})

test('a vest leaves the head exposed, and even full equipment leaves the legs exposed', () => {
  const vest = new Damageable('vest')
  assert.deepEqual(vest.takeHit('head', ak47), { zone: 'head', damage: 100, absorbed: 0, health: 0, armor: 100 })
  assert.equal(vest.takeHit('body', ak47).armor, 100)

  const full = new Damageable('helmet')
  assert.deepEqual(full.takeHit('legs', m4a4), { zone: 'legs', damage: 25, absorbed: 0, health: 75, armor: 100 })
  assert.ok(full.helmet)
})

test('the hit that exhausts a vest is only partially protected', () => {
  const target = new Damageable('vest')
  const first = target.takeHit('body', m4a4)
  target.takeHit('body', m4a4)
  const last = target.takeHit('body', m4a4)
  assert.deepEqual(first, { zone: 'body', damage: 26, absorbed: 9, health: 74, armor: 65 })
  assert.deepEqual(last, { zone: 'body', damage: 27, absorbed: 8, health: 21, armor: 0 })
  assert.deepEqual(target.takeHit('body', m4a4), { zone: 'body', damage: 21, absorbed: 0, health: 0, armor: 0 })
})

test('the helmet draws from the vest pool and penetration belongs to the incoming round', () => {
  const target = new Damageable('helmet')
  target.takeHit('body', m4a4)
  const hit = target.takeHit('head', { damage: m4a4.damage, penetration: .5 })
  assert.deepEqual(hit, { zone: 'head', damage: 65, absorbed: 33, health: 9, armor: 0 })
  assert.ok(!target.helmet)
  assert.equal(target.takeHit('head', m4a4).absorbed, 0)
})
