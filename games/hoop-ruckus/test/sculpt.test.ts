import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3, type BufferGeometry } from 'three'

import { blob, loft, sweep } from '../src/render/sculpt.ts'

// Positive when the faces of a closed shape point outwards.
function volume(geometry: BufferGeometry) {
  const position = geometry.getAttribute('position')
  const index = geometry.index!
  const corner = (i: number) => new Vector3().fromBufferAttribute(position, index.getX(i))
  let sum = 0
  for (let i = 0; i < index.count; i += 3) sum += corner(i).dot(corner(i + 1).cross(corner(i + 2))) / 6
  return sum
}

test('every modelled shape faces outwards, whichever way a tube runs', () => {
  assert.ok(volume(loft([{ y: 0, rx: 0 }, { y: 0.1, rx: 0.2 }, { y: 0.9, rx: 0.2 }, { y: 1, rx: 0 }])) > 0)
  assert.ok(volume(blob(0.3)) > 0)

  for (const [x, y, z] of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [0, 0, 1], [-0.6, 0.5, -0.6]] as const) {
    const tube = sweep([[0, 0, 0], [x / 2, y / 2, z / 2], [x, y, z]], [0, 0.2, 0])
    assert.ok(volume(tube) > 0, `towards ${x}, ${y}, ${z}`)
  }
})
