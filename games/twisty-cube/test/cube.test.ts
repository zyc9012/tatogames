import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector2 } from 'three'

import { axes, Cube, faceMove, faces, inverse, scramble, sizes } from '../src/cube.ts'
import { pickSwipes } from '../src/render/drag.ts'

test('a clockwise right turn carries the front stickers upwards and does not move the left side', () => {
  const cube = new Cube(3)
  const corner = cube.pieces.find(({ position: p }) => p.x === 2 && p.y === 0 && p.z === 2)!
  const left = cube.pieces.filter(piece => piece.position.x === 0)
  const before = structuredClone(left)

  cube.turn(faceMove(3, 'R'))

  assert.deepEqual(corner.position, { x: 2, y: 2, z: 2 })
  assert.deepEqual(corner.stickers.find(s => s.color === 'F')!.normal, { x: 0, y: 1, z: 0 })
  assert.deepEqual(left, before)
  assert.equal(cube.solved, false)
})

test('keyboard turns reach every layer, including both inner slices of the 4×4', () => {
  for (const size of sizes) {
    const cube = new Cube(size)
    const original = new Cube(size)
    const reached = new Set<string>()

    for (const face of faces) {
      for (const inner of [false, true]) {
        const move = faceMove(size, face, false, inner)
        reached.add(`${move.axis}${move.layer}`)
        cube.turn(move)

        assert.equal(cube.solved, false)

        cube.turn(faceMove(size, face, true, inner))

        assert.deepEqual(cube, original)
      }
    }

    assert.equal(reached.size, 3 * size)
  }
})

test('turning all parallel layers keeps a solved cube solved in any orientation', () => {
  for (const size of sizes) {
    const cube = new Cube(size)

    for (const axis of axes) {
      for (let layer = 0; layer < size; layer++) cube.turn({ axis, layer, direction: 1 })
      assert.ok(cube.solved)
    }
  }
})

test('a vertical drag on the same screen column selects opposite inner slices after orbiting behind', () => {
  const camera = new PerspectiveCamera(40, 1, 0.1, 50)

  for (const side of [1, -1]) {
    camera.position.set(0, 0, side * 10)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()

    const swipes = pickSwipes(camera, 4, new Vector2(0.2, 0.2))
    const vertical = swipes?.find(swipe => Math.abs(swipe.tangent.y) > 0.99)

    assert.equal(vertical?.axis, 'x')
    assert.equal(vertical.layer, side === 1 ? 2 : 1)
    assert.equal(Math.sign(vertical.tangent.y), side)
    assert.equal(pickSwipes(camera, 4, new Vector2(0.9, 0.9)), null)
  }
})

test('a scramble is solvable by reversing its legal moves without position or color drift', () => {
  for (const size of sizes) {
    const moves = scramble(size)
    const cube = new Cube(size, moves)

    assert.equal(cube.solved, false)

    const positions = new Set(cube.pieces.map(p => JSON.stringify(p.position)))
    assert.equal(positions.size, cube.pieces.length)

    for (const move of moves.reverse()) cube.turn(inverse(move))

    assert.deepEqual(cube, new Cube(size))
  }
})
