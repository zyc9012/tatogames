import assert from 'node:assert/strict'
import { test } from 'node:test'
import { InstancedMesh, Matrix4, Mesh, Raycaster, Texture, Vector3 } from 'three'

import { water } from '../src/maps/emberhalt/lake.ts'
import { bWindow, courts, parapetTop, posts, sites, solids, trees } from '../src/maps/emberhalt/layout.ts'
import { marks } from '../src/maps/emberhalt/marks.ts'
import { lake, m, streets, waterline } from '../src/maps/emberhalt/plan.ts'
import { semaphores } from '../src/maps/emberhalt/signals.ts'
import { length, trainAt, trainLength } from '../src/maps/emberhalt/viaduct.ts'
import { topAt, within } from '../src/maps/geometry.ts'
import { slide, trace } from '../src/simulation/collision.ts'
import { mockCanvas } from './model.ts'

test('the B window blocks ground-level shots but its whole opening is clear from either crate', () => {
  for (const side of [-1, 1]) {
    const cast = (y: number, z = 98) =>
      trace(solids, { x: m(197 - side * 21), y, z: m(z) }, { x: side, y: 0, z: 0 }, 0, m(42))?.solid.surface
    assert.equal(cast(2.1), 'crate')
    assert.equal(cast(1.65 + 1.61), 'wall')
    assert.equal(cast(5), 'deck')
    for (const z of [91.1, 98, 104.9]) {
      for (const y of [bWindow.sill.top + .01, 2.5 + 1.61, bWindow.lintel.bottom - .01]) assert.equal(cast(y, z), undefined)
    }
  }
})

test('the ring on each site lies inside the court where the disruptor can be armed', context => {
  mockCanvas(context, new Proxy({}, { get: () => () => {}, set: () => true }))
  const rings = marks().children.filter(mark => Math.abs(mark.rotation.x + Math.PI / 2) < 1e-6)
  assert.equal(rings.length, 2)
  for (const [i, site] of (['a', 'b'] as const).entries()) {
    const ring = rings[i]!
    assert.ok(ring instanceof Mesh)
    const reach = ring.geometry.parameters.width * 237 / 512, { x, y, z } = ring.position
    for (let a = 0; a < 6.28; a += .3) assert.ok(within(courts[site], { x: x + reach * Math.cos(a), y, z: z + reach * Math.sin(a) }))
  }
})

test('every semaphore stands clear until the disruptor is armed, falls to danger and clears for the next round', () => {
  const { group, set } = semaphores()
  const arms = group.children[0]
  assert.ok(arms instanceof InstancedMesh && arms.count > 8)
  const place = new Matrix4(), along = new Vector3()
  const rises = () => Array.from({ length: arms.count }, (_, i) => {
    arms.getMatrixAt(i, place)
    return along.setFromMatrixColumn(place, 0).negate().y
  })

  assert.ok(rises().every(y => y > .6))
  set(20, 20)
  assert.ok(rises().every(y => y > .6))
  set(24, 20)
  assert.ok(rises().every(y => Math.abs(y) < .01))
  set(0)
  assert.ok(rises().every(y => y > .6))
  set(20, 20, true)
  assert.ok(rises().every(y => Math.abs(y) < .01), 'the arms do not swing with reduced motion')
})

test('a round begins with the train on the viaduct, and each one is gone before the next arrives', () => {
  assert.ok(trainAt(0) - trainLength > 0 && trainAt(0) < length)
  let last = trainAt(0), arrivals = 0
  for (let time = .5; time < 200; time += .5) {
    const next = trainAt(time)
    if (next < last) {
      arrivals++
      assert.ok(last - trainLength > length && next < 0)
    }
    last = next
  }
  assert.equal(arrivals, 2)
})

test('the lake fills both bays beside the platform but never shows through the floors of the town', () => {
  const textures = Array.from({ length: 4 }, () => new Texture()) as [Texture, Texture, Texture, Texture]
  const [shore, panorama, swell, weather] = textures
  const mesh = water({ shore, panorama, swell, weather }, { time: { value: 0 }, train: { value: 0 } })
  const depth = (x: number, z: number) => new Raycaster(new Vector3(x, 20, z), new Vector3(0, -1, 0)).intersectObject(mesh)[0]?.point.y
  for (const { x0, z0, x1, z1 } of lake) assert.ok(Math.abs(depth(m((x0 + x1) / 2), m((z0 + z1) / 2))! - waterline) < 1e-6)
  for (const s of streets) assert.equal(depth((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2), undefined)
  // The pit lies deeper than the lake.
  assert.ok(streets.some(s => topAt(s, s.x1, s.z1) < waterline))
})

test('trunks and masts on the beds stop bodies and shots, and nobody steps from the platform onto the boathouse', () => {
  for (const [list, surface] of [[trees, 'crate'], [posts, 'beam']] as const) for (const { x, y, z } of list) {
    const hit = trace(solids, { x: x - 2, y: y + 1, z }, { x: 1, y: 0, z: 0 }, 0, 3)
    assert.ok(hit && Math.abs(hit.distance - 2) < .4, `${surface} at ${x}, ${z}`)
    assert.equal(hit.solid.surface, surface)
  }
  const player = { x: m(694), y: parapetTop, z: m(24) }
  for (let i = 0; i < 40; i++) slide(solids, player, .05, 0, 1.8, .4)
  assert.ok(player.x < m(695))
})
