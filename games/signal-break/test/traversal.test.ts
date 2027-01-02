import assert from 'node:assert/strict'
import { test } from 'node:test'

import { block } from '../src/maps/geometry.ts'
import { solids, starts } from '../src/maps/emberhalt/layout.ts'
import { brow, m, pavementAt } from '../src/maps/emberhalt/plan.ts'
import { ceilingAt, radius, trace } from '../src/simulation/collision.ts'
import { Player, type Start } from '../src/simulation/player.ts'

const walk = { forward: 1, right: 0, crouch: false, walk: false, jump: false }

function follow(start: Start, points: [number, number][]) {
  const p = new Player(start)
  for (const [east, south] of points) {
    const x = m(east)
    const z = m(south)
    for (let i = 0; i < 500; i++) {
      const dx = x - p.position.x
      const dz = z - p.position.z
      if (Math.hypot(dx, dz) < .36) break
      p.yaw = Math.atan2(dx, -dz)
      p.move(solids, walk)
    }
    assert.ok(Math.hypot(x - p.position.x, z - p.position.z) < .36,
      `Blocked on the way to ${x},${z} at ${JSON.stringify(p.position)}`)
  }
  return p.position.y
}

test('the west courtyard and top mid have no direct passage or sightline in either direction', () => {
  // A scan across row 475 of the plan leaves a gap from column 204 to 295.
  for (const [x, y, side, edge] of [[140, 1.65, 1, 204], [355, 1.8, -1, 295]] as const) {
    const p = new Player({ x: m(x), y, z: m(475.5), yaw: side * Math.PI / 2 })
    const wall = trace(solids, p.eye, { x: side, y: 0, z: 0 })
    assert.ok(wall && Math.abs(m(x) + side * wall.distance - m(edge)) < m(1))
    for (let i = 0; i < 260; i++) p.move(solids, { ...walk, jump: i === 93 })
    assert.ok((p.position.x - m(250)) * side < 0)
  }
})

test('both levels of the west passage connect B, south spawn and mid', () => {
  const route: [number, number][] = [[92, 690], [92, 491], [139, 476], [139, 355]]
  assert.equal(follow(starts.south, [...route, [84, 355], [84, 180], [164, 180], [164, 96]]), 1.65)
  assert.equal(follow(starts.south, [...route, [236, 358], [236, 309], [350, 309], [350, 191]]), 0)
})

test('short reaches the A deck above a traversable north spawn underpass', () => {
  assert.equal(follow(starts.south, [
    [460, 680], [460, 645], [351, 640], [351, 470], [391, 450], [391, 305], [484, 305],
    [484, 102], [612, 102], [612, 129],
  ]), 3.6)
  assert.equal(follow(starts.north, [[663, 187], [663, 390]]), 0)
  const eye = { x: m(447), y: 1.6, z: m(185) }
  assert.ok(trace(solids, eye, { x: 1, y: 0, z: 0 })!.distance > 30)
  assert.equal(trace(solids, { ...eye, x: m(485) }, { x: 0, y: 1, z: 0 })!.distance, 3.13 - eye.y)
})

test('the walls below the road are jumped near their upper ends, and only the last one from below', () => {
  // In plan units along the road, and whether a run with jumps gets over from either side.
  const spots = [[341, true, false], [365, false, false], [377, true, false], [403, false, false], [416, true, true]] as const
  for (const [x, down, up] of spots) {
    for (const [z, y, yaw, over] of [[666, pavementAt(x), 0, down], [645, 1.8, Math.PI, up]] as const) {
      const p = new Player({ x: m(x), y, z: m(z), yaw })
      for (let i = 0; i < 150; i++) p.move(solids, { ...walk, jump: p.grounded })
      assert.equal(yaw ? p.position.z > m(659) : p.position.z < m(656), over, `${x} from ${yaw ? 'below' : 'above'}`)
    }
  }
})

test('a ramp and stairs lead up from the coal yard to the goods platform, and its edge only down', () => {
  for (const x of [84, 107]) assert.equal(follow({ x: m(x), y: 1.65, z: m(550), yaw: Math.PI }, [[x, 645], [180, 645]]), brow)
  const edge = (z: number, y: number, yaw: number) => {
    const p = new Player({ x: m(165), y, z: m(z), yaw })
    for (let i = 0; i < 150; i++) p.move(solids, { ...walk, jump: p.grounded && y < brow })
    return p.position
  }
  assert.equal(edge(585, brow, 0).y, 1.65)
  assert.ok(edge(550, 1.65, Math.PI).z < m(567))
})

test('the back of short screens defense spawn from A without sealing the underpass', () => {
  const eye = new Player({ x: m(561), y: 3.6, z: m(108.5), yaw: 0 }).eye
  for (const row of [122, 142, 168, 194]) {
    const ray = { x: m(470) - eye.x, y: 0, z: m(row) - eye.z }
    const hit = trace(solids, eye, ray)
    assert.ok(hit && hit.distance < 1, `Open sightline through row ${row}`)
  }

  const below = { x: m(550), y: 1.61, z: m(182) }
  assert.ok(trace(solids, below, { x: -1, y: 0, z: 0 })!.distance > m(110))
})

test('the low parapet wraps the A platform, including the return behind the crate', () => {
  // Probe the platform lip from the lane, including both sides of each bend.
  for (const [x, z, dx, dz] of [
    [553, 139, 0, -1], [590, 139, 0, -1], [595, 139, 0, -1],
    [597, 141, 1, 0], [597, 151, 1, 0], [600, 156, 0, -1],
    [612, 156, 0, -1], [633, 156, 0, -1], [636, 149, -1, 0],
    [639, 91, -1, 0], [510, 165, -1, 0], [619, 25, 0, -1], [695, 56, 1, 0],
    [698, 76, 0, -1],
  ] as const) {
    const origin = { x: m(x) - dx * .5, y: 3.6 + .55, z: m(z) - dz * .5 }
    const direction = { x: dx, y: 0, z: dz }
    const low = trace(solids, origin, direction)
    assert.ok(low && Math.abs(low.distance - .5) < .001, `Open wall at ${x},${z}`)
    const high = trace(solids, { ...origin, y: 3.6 + .65 }, direction)
    // The back of the crate is exactly one survey unit behind the lip.
    assert.ok(!high || high.distance >= low.distance + m(1), `High wall at ${x},${z}`)
  }
})

test('walking stops at the A lip, jumping clears it, and the seaward ledge ends at the wall', () => {
  for (const [x, z, yaw, edge] of [
    [612, 136, Math.PI, 154], [589, 120, Math.PI, 137], [615, 147, -Math.PI / 2, 599],
  ] as const) {
    const player = new Player({ x: m(x), y: 3.6, z: m(z), yaw })
    for (let i = 0; i < 70; i++) player.move(solids, walk)
    const p = player.position
    assert.ok(Math.abs((yaw < 0 ? p.x - radius : p.z + radius) - m(edge)) < .001)
    assert.equal(p.y, 3.6)
  }

  const jump = new Player({ x: m(612), y: 3.6, z: m(137), yaw: Math.PI })
  for (let i = 0; i < 90; i++) jump.move(solids, { ...walk, jump: i === 8 })
  assert.ok(jump.position.z > m(156) && jump.grounded)
  assert.equal(jump.position.y, 0)

  const sea = new Player({ x: m(614), y: 3.6, z: m(43), yaw: 0 })
  for (let i = 0; i < 120; i++) sea.move(solids, { ...walk, jump: i === 10 })
  assert.ok(sea.position.z >= m(23) - radius && sea.grounded)
})

test('the long gates, corner and ramp connect spawn to A, and B doors connect to north spawn', () => {
  assert.equal(follow(starts.south, [
    [478, 690], [478, 521], [531, 521], [531, 391], [663, 391],
    [663, 196], [663, 62], [612, 62], [612, 129],
  ]), 3.6)
  assert.equal(follow(starts.north, [[319, 184], [248, 176], [164, 176], [164, 96]]), 1.65)
})

test('the narrow middle lane opens onto the gap between the mid doors', () => {
  const { eye, yaw } = new Player(starts.south)
  const door = trace(solids, eye, { x: Math.tan(yaw), y: -.039, z: -1 })
  assert.ok(door && eye.z - door.distance < m(268))
})

test('each gate has two angled leaves on opposite sides of a clear sight gap', () => {
  // Look into each entrance from the approach, including both ends of Long.
  for (const [x, z, floor, dx, dz, swing] of [
    [350.5, 291, 0, 0, -1, 1],
    [182, 176, 1.65, 1, 0, 1],
    [531, 405, 0, 0, 1, -1],
    [531, 519, 1.8, 0, -1, -1],
  ] as const) {
    const cast = (offset: number) => trace(solids, {
      x: m(x - dz * offset), y: floor + 1.61, z: m(z + dx * offset),
    }, { x: dx, y: 0, z: dz })
    const center = cast(0)
    const left = cast(-8)
    const right = cast(8)
    assert.ok(!center || center.distance > m(30))
    assert.ok(left && right && left.distance < m(30) && right.distance < m(30))
    assert.ok((right.distance - left.distance) * swing > m(4))
    for (const { normal } of [left, right]) {
      assert.ok(Math.abs(normal.x) > .35 && Math.abs(normal.z) > .35)
    }
  }
})

test('the B leaf stops the player at the same face as a ray, but its staggered entry fits both ways', () => {
  const p = new Player({ x: m(182), y: 1.65, z: m(162), yaw: Math.atan2(15, -7.3) })
  const eye = p.eye
  const contact = trace(solids, eye, { x: Math.sin(p.yaw), y: 0, z: -Math.cos(p.yaw) })!
  for (let i = 0; i < 60; i++) p.move(solids, walk)
  const travel = Math.hypot(p.position.x - eye.x, p.position.z - eye.z)
  assert.ok(Math.abs(travel + radius - contact.distance) < .001)

  assert.equal(follow({ x: m(173), y: 1.65, z: m(176), yaw: 0 }, [[218, 176], [173, 176]]), 1.65)
})

test('the B window takes a jump onto a crate and a crouch jump from either side', () => {
  for (const side of [-1, 1]) {
    const p = new Player({ x: m(197 - side * 24), y: 1.65, z: m(98), yaw: side * Math.PI / 2 })
    const upright = p.height
    const down = { x: 0, y: -1, z: 0 }
    for (let i = 0; i < 64; i++) p.move(solids, { ...walk, jump: i === 5 })
    assert.ok(p.grounded && (p.position.x - m(197)) * side < 0)
    assert.equal(trace(solids, p.eye, down)?.solid.surface, 'crate')
    const crateHeight = p.position.y

    // Even from the crate, a standing jump cannot clear the lintel.
    for (let i = 0; i < 64; i++) p.move(solids, { ...walk, jump: i === 0 })
    assert.ok(p.grounded && (p.position.x - m(197)) * side < 0)
    assert.equal(p.position.y, crateHeight)

    let entered = false
    for (let i = 0; i < 110; i++) {
      p.move(solids, { ...walk, jump: i === 0, crouch: !entered })
      if (Math.abs(p.position.x - m(197)) < m(2)) {
        entered = true
        assert.ok(p.position.y > crateHeight && p.height < upright)
        assert.ok(p.position.y + p.height <= ceilingAt(solids, p.position))
      }
    }
    assert.ok(entered && p.grounded && (p.position.x - m(197)) * side > m(13))
    assert.equal(p.position.y, 1.65)
    assert.equal(p.height, upright)
  }
})

test('jumping out of the sunken pit lands on the slope, never below the level', () => {
  const p = new Player({ x: m(665), y: -1.35, z: m(480), yaw: 0 })
  for (let i = 0; i < 115; i++) p.move(solids, { ...walk, jump: i === 3 })
  assert.ok(p.grounded)
  assert.equal(p.position.y, 0)
  assert.ok(p.position.z < m(419))
})

test('jumping uphill across a mid ramp seam does not launch the player backwards', () => {
  const p = new Player({ x: m(357), z: m(357.93), y: .684, yaw: Math.PI })
  const z = p.position.z
  p.move(solids, { ...walk, jump: true })
  assert.ok(p.position.z > z && p.position.z - z < .1)
  assert.ok(!p.grounded)
})

test('a jump from the bed along the lake ends on the near side of the water', () => {
  const p = new Player({ x: m(760), y: 1.22, z: m(301), yaw: Math.PI / 2 })
  for (let i = 0; i < 100; i++) p.move(solids, { ...walk, jump: i === 4 })
  assert.ok(p.grounded)
  assert.equal(p.position.y, 1.22)
  assert.ok(p.position.x < m(768) + .33)
})

test('the slanted wall at the back of B agrees with the floor, collision and line of sight', () => {
  const p = new Player({ x: m(145), y: 1.65, z: m(248), yaw: Math.PI / 2 })
  const hit = trace(solids, p.eye, { x: 1, y: 0, z: 0 })!
  assert.ok(Math.abs(p.eye.x + hit.distance - m(172)) < m(1))
  assert.ok(hit.normal.x < -.6 && hit.normal.z < -.6)
  for (let i = 0; i < 55; i++) p.move(solids, walk)
  assert.ok(p.position.z < m(248))
  assert.equal(p.position.y, 1.65)
})

test('a player who stands up under a low ceiling can still walk out from under it', () => {
  const tunnel = [block('paving', -3, -9, 3, 9, -1, .2), block('deck', -3, -3, 3, 3, 1.45, 2)]
  const player = new Player({ x: 0, y: .2, z: 0, yaw: 0 })
  for (let i = 0; i < 20; i++) player.move(tunnel, { ...walk, forward: 0, crouch: true })
  for (let i = 0; i < 3 * 64; i++) player.move(tunnel, walk)
  assert.ok(player.position.z < -4 && player.height > 1.7)
})

test('stairs that begin at the top of a slope can be walked up', () => {
  // Approaching feet stand lower than the underside of the first tread.
  const slope = { ...block('paving', -2, -4, 2, 0, -1, -.12), dz: .03 }
  const stairs = Array.from({ length: 6 }, (_, i) => block('step', -2, i * .34, 2, (i + 1) * .34, -.01, (i + 1) * .19))
  const player = new Player({ x: 0, y: -.12, z: -4, yaw: Math.PI })
  for (let i = 0; i < 2 * 64; i++) player.move([slope, ...stairs, block('paving', -2, 2.04, 2, 9, -1, 1.14)], walk)
  assert.ok(player.position.z > 2.4 && Math.abs(player.position.y - 1.14) < .001, JSON.stringify(player.position))
})

test('someone who crouches out of a low opening slides along a step that has no headroom yet', () => {
  // The step lies round the corner, beside the lintel.
  const world = [block('paving', -9, -9, 9, 9, -1, 0), block('step', -9, -2, 0, .3, -.01, .19), block('wall', -9, .3, 0, 9, -1, 3),
    block('wall', 0, 0, 9, .3, 1.25, 3)]
  const player = new Player({ x: .5, y: 0, z: 1.5, yaw: -Math.PI / 4 })
  for (let i = 0; i < 20; i++) player.move(world, { ...walk, forward: 0, crouch: true })
  for (let i = 0; i < 2 * 64; i++) player.move(world, { ...walk, crouch: true })
  assert.ok(player.position.x < -.5 && Math.abs(player.position.y - .19) < .001, JSON.stringify(player.position))
})
