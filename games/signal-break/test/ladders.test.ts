import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Navigation } from '../src/ai/navigation.ts'
import { Walker } from '../src/ai/walker.ts'
import { block, ladder } from '../src/maps/geometry.ts'
import { trace } from '../src/simulation/collision.ts'
import { Firearm, firearms } from '../src/simulation/firearm.ts'
import { Player, runSpeed, tick, walkSpeed } from '../src/simulation/player.ts'
import { Recoil } from '../src/simulation/recoil.ts'

const top = 3.4
const rungs = ladder(4.97, 5, { x: -1, z: 0 }, 0, top)
const world = [block('paving', 0, 0, 10, 10, -1, 0), block('deck', 5, 0, 10, 10, 2.9, top), rungs]
const still = { forward: 0, right: 0, jump: false, walk: false, crouch: false }
const ahead = { ...still, forward: 1 }
const east = Math.PI / 2, west = -east

function walk(body: Player, input: typeof still, until: () => boolean, limit = 4) {
  let time = 0
  while (!until()) {
    body.move(world, input)
    time += tick
    assert.ok(time < limit, `stuck at ${JSON.stringify(body.position)}`)
  }
  return time
}

test('walking into a ladder climbs it as fast as one runs and carries on over the floor above', () => {
  const body = new Player({ x: 3.5, y: 0, z: 5.1, yaw: east })
  walk(body, ahead, () => !!body.climbing)
  const time = walk(body, ahead, () => body.grounded)
  assert.ok(Math.abs(time - top / runSpeed) < .05, `${time}`)
  assert.equal(body.position.y, top)
  walk(body, ahead, () => body.position.x > 7)
  assert.equal(body.position.y, top)
})

test('walking off the edge takes hold of the ladder, a jump past it falls', () => {
  for (const [yaw, input] of [[west, ahead], [east, { ...still, forward: -1 }]] as const) {
    const body = new Player({ x: 6, y: top, z: 5, yaw })
    walk(body, input, () => !!body.climbing)
    assert.ok(body.position.y > top - .02)
    const time = walk(body, input, () => body.grounded)
    assert.ok(Math.abs(time - top / runSpeed) < .05, `${time}`)
    assert.equal(body.position.y, 0)
  }

  const body = new Player({ x: 5.5, y: top, z: 5, yaw: west })
  body.move(world, { ...ahead, jump: true })
  walk(body, ahead, () => body.grounded && body.position.y < 1)
  assert.equal(body.climbing, undefined)
  assert.ok(body.position.x < 4)

  // Beside the ladder there is nothing to hold on to.
  const beside = new Player({ x: 6, y: top, z: 6, yaw: west })
  assert.ok(walk(beside, ahead, () => beside.grounded && beside.position.y < 1) < 1.2)
})

test('the view decides which way a climber goes, and a jump lets go', () => {
  const body = new Player({ x: 4, y: 0, z: 5, yaw: east })
  walk(body, ahead, () => body.position.y > 2)
  body.move(world, still)
  const { y } = body.position
  body.move(world, still)
  assert.equal(body.position.y, y)
  assert.equal(body.pace, 0)

  body.look(0, -1.2)
  body.move(world, ahead)
  assert.ok(body.position.y < y)
  // Quiet feet stay below the pace that others can hear.
  body.move(world, { ...ahead, walk: true })
  assert.ok(Math.abs(body.pace - walkSpeed) < .01)

  body.move(world, { ...still, jump: true })
  assert.equal(body.climbing, undefined)
  walk(body, ahead, () => body.grounded)
  assert.equal(body.position.y, 0)
  assert.ok(body.position.x < 4.6)
})

test('a climber can shoot, but no better than in the air, and shots pass between the rungs', () => {
  const body = new Player({ x: 4, y: 0, z: 5, yaw: east })
  walk(body, ahead, () => body.position.y > 1)
  body.move(world, still)
  const flying = new Player({ x: 2, y: 0, z: 5, yaw: east })
  flying.move(world, { ...still, jump: true })
  const gun = new Firearm(firearms['AK-47'])
  const [onRungs, inAir] = [body, flying].map(player => {
    const recoil = new Recoil()
    recoil.step(gun, player, 0)
    return recoil.inaccuracy(gun, player, 0)
  }) as [number, number]
  assert.ok(onRungs > .14 && inAir > onRungs)
  assert.equal(trace(world, { x: 3, y: 1.5, z: 5 }, { x: 1, y: 0, z: 0 }, 0, 4), undefined)
})

test('bots climb both ways, one at a time, and their routes count the climb', () => {
  const map = new Navigation(world, world.filter(s => !s.facing))
  const low = { x: 2.25, y: 0, z: 5.25 }, high = { x: 8.25, y: top, z: 5.25 }
  assert.equal(map.walkingDistance(low, high), Infinity)
  map.linkLadder(rungs)
  // Six metres level and the whole ladder.
  assert.ok(Math.abs(map.walkingDistance(low, high) - 6 - top) < 1.5, `${map.walkingDistance(low, high)}`)
  assert.equal(map.route(low, high, 'window'), undefined)

  const squad = [low, { ...low, z: 4.5 }].map((at, first) => new Walker(at,
    { map, posts: [high, low], first: 0, opening: high, seed: first }))
  const orders = [{ reload: 0, investigate: high }, { reload: 0, investigate: high }]
  const crowd = squad.map(walker => ({ position: walker.body.position, walker }))
  let together = 0
  function run(goals: typeof orders, done: () => boolean) {
    for (let i = 0; i < 64 * 20 && !done(); i++) {
      squad.forEach((walker, k) => walker.step(world, crowd, goals[k]!))
      if (squad.every(w => w.body.climbing)) together++
      for (const { previous, current } of squad) assert.ok(Math.hypot(current.x - previous.x, current.z - previous.z) < .2)
    }
    assert.ok(done(), squad.map(w => JSON.stringify(w.body.position)).join())
  }
  run(orders, () => squad.every(w => w.body.grounded && w.body.position.y === top && !w.crossing))
  const down = [{ reload: 0, investigate: low }, { reload: 0, investigate: { ...low } }]
  run(down, () => squad.every(w => w.body.grounded && w.body.position.y === 0 && w.body.position.x < 3.4))
  assert.equal(together, 0)
})
