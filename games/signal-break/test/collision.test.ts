import assert from 'node:assert/strict'
import { test } from 'node:test'

import { sequence } from '../src/ai/random.ts'
import { block, turned, type Solid } from '../src/maps/geometry.ts'
import { ceilingAt, floorAt, trace, type Contact } from '../src/simulation/collision.ts'

const random = sequence(41)
const between = (low: number, high: number) => low + random() * (high - low)

// More solids than the search indexes, half of them sharing a face with another.
const world: Solid[] = [block('paving', 0, 0, 60, 60, -1, 0)]
while (world.length < 320) {
  const x = between(0, 58), z = between(0, 58), w = between(.1, 9), d = between(.1, 3)
  const wall = block('wall', x, z, x + w, z + d, between(-.5, 2), between(2, 5))
  world.push(wall, { ...block('crate', x, z - 1, x + w, z, 0, wall.top), dx: .1 },
    turned('gate', x, z, w, d, between(0, 3), 0, 3))
}

test('indexed rays and bodies find what a full scan finds, down to which of two flush faces is hit', () => {
  // Lists this short are always scanned in full.
  const parts = Array.from({ length: Math.ceil(world.length / 100) }, (_, i) => world.slice(i * 100, i * 100 + 100))
  function scan(cast: (part: readonly Solid[]) => Contact | undefined) {
    let nearest: Contact | undefined
    for (const part of parts) {
      const hit = cast(part)
      if (hit && hit.distance < (nearest?.distance ?? Infinity)) nearest = hit
    }
    return nearest
  }

  let hits = 0
  for (let i = 0; i < 4000; i++) {
    const eye = { x: between(-3, 63), y: between(-.2, 5), z: between(-3, 63) }
    // Include rays along an axis, which run down the seams between squares.
    const dir = { x: i % 5 ? between(-1, 1) : 0, y: between(-.2, .2), z: i % 7 ? between(-1, 1) : 0 }
    const padding = i % 3 ? 0 : .35
    const limit = i % 4 ? Infinity : 6
    const found = trace(world, eye, dir, padding, limit)
    assert.deepEqual(found, scan(part => trace(part, eye, dir, padding, limit)))
    if (found) hits++
    assert.equal(floorAt(world, eye, .24), Math.max(...parts.map(part => floorAt(part, eye, .24))))
    assert.equal(ceilingAt(world, eye), Math.min(...parts.map(part => ceilingAt(part, eye))))
  }
  assert.ok(hits > 2000)
})
