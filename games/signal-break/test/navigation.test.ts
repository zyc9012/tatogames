import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Navigation } from '../src/ai/navigation.ts'
import { Walker, type Occupant } from '../src/ai/walker.ts'
import { block, type Point } from '../src/maps/geometry.ts'
import { bWindow, sites, solids, starts } from '../src/maps/emberhalt/layout.ts'
import { emberhaltNavigation, emberhaltRound } from '../src/maps/emberhalt/navigation.ts'
import { m } from '../src/maps/emberhalt/plan.ts'
import { ceilingAt, floorAt, radius } from '../src/simulation/collision.ts'
import { runSpeed, tick } from '../src/simulation/player.ts'
import { radarPoint } from '../src/ui/radar.ts'

const map = emberhaltNavigation()
const idle = { forward: 0, right: 0, walk: false, jump: false, crouch: false, aim: false, reload: false, fire: false }

test('the local radar follows the viewer, keeps forward up and clips distant bearings to the rim', () => {
  const eye = starts.south
  const east = { ...eye, x: eye.x + 9 }
  assert.deepEqual(radarPoint(eye, 0, east, 2), { x: 9, y: 0, edge: false })
  const ahead = radarPoint(eye, Math.PI / 2, east, 2)
  assert.ok(Math.abs(ahead.x) < 1e-6 && ahead.y === -9)
  const far = radarPoint(eye, 0, { ...eye, x: eye.x + 60, z: eye.z - 80 }, 2)
  assert.ok(far.edge && Math.abs(Math.hypot(far.x, far.y) - 28) < 1e-6)
  assert.ok(Math.abs(far.x / far.y + .75) < 1e-6)
  const moved = radarPoint(east, Math.PI, east, 2)
  assert.equal(Math.hypot(moved.x, moved.y), 0)
})

function travel(from: Point, goal: Point, crowd: Occupant[] = []) {
  const agent = new Walker(from, { map, posts: [goal], first: 0 })
  const frames = []
  for (let i = 0; i < 40 / tick; i++) {
    agent.step(solids, crowd)
    const { previous, current: p, body } = agent
    assert.ok(Math.hypot(p.x - previous.x, p.z - previous.z) <= runSpeed * tick + 1e-6)
    assert.ok(p.y + body.height <= ceilingAt(solids, p) + 1e-6)
    frames.push(p)
    if (body.grounded && Math.hypot(goal.x - p.x, goal.y - p.y, goal.z - p.z) < .5) return frames
  }
  assert.fail(`Could not reach ${JSON.stringify(goal)} from ${JSON.stringify(from)}`)
}

test('the same horizontal coordinates above and below the bridge require a trip around the ramp', () => {
  const below = { x: m(486), z: m(170), y: 0 }
  const above = { ...below, y: 3.6 }
  const crossing = travel(below, above)
  assert.ok(crossing.some(p => p.x > m(636) && p.y > 1 && p.y < 3))
  assert.ok(crossing.every(p => p.air === 0))

  for (const [from, to] of [[starts.long, starts.south], [starts.north, sites.b], [starts.tunnels, starts.north]] as const) {
    assert.ok(travel(from, to).every(p => p.air === 0))
  }
})

test('bots jump from their road over its low walls in stride, but walk round them on the way back', () => {
  const lane = { x: m(346), y: 1.8, z: m(600) }
  const there = travel(starts.south, lane), back = travel(lane, starts.south)
  const jump = there.filter(p => p.air > 0)
  assert.ok(jump.length && jump.every(p => Math.hypot(p.vx, p.vz) > 3))
  assert.ok(there.every((p, i) => !i || Math.abs(p.air - there[i - 1]!.air) < .15), 'the legs kick at the top of the wall')
  assert.ok(back.every(p => p.air === 0) && back.length > 1.4 * there.length)
})

test('walk routes cannot cut a thin barrier or snap to a blocked or unsupported destination', () => {
  const road = block('paving', -5, -3, 5, 3, -1, 0)
  const wall = block('wall', -.04, -3, .04, 3, 0, 1)
  const graph = new Navigation([road, wall], [road])
  const start = { x: -3, y: 0, z: 0 }
  for (const point of [{ ...start, x: 3 }, { ...start, x: 0 }, { ...start, y: 3.6 }]) {
    assert.equal(graph.route(start, point), undefined)
  }
})

test('a tactical order resumes after a teammate clears a corridor with no detour', () => {
  const road = block('paving', -.65, -1, .65, 10, -1, 0)
  const world = [road, block('wall', -1, -1, -.65, 10, 0, 3), block('wall', .65, -1, 1, 10, 0, 3)]
  const start = { x: 0, y: 0, z: 0 }
  const goal = { ...start, z: 8 }
  const agent = new Walker(start, { map: new Navigation(world, [road]), posts: [goal], first: 0 })
  const order = { investigate: goal, reload: 0 }
  const teammate = { position: { ...start, z: 3 } }
  for (let i = 0; i < 4 / tick; i++) agent.step(world, [teammate], order)
  assert.ok(agent.current.z > 1 && agent.current.z < teammate.position.z)
  for (let i = 0; i < 5 / tick; i++) agent.step(world, [], order)
  assert.ok(Math.abs(agent.current.z - goal.z) < .5)
})

test('a walker can climb and crouch through B in either direction, but uses the doors if the sill is busy', () => {
  const outside = { x: m(219), y: 1.65, z: m(95) }
  for (const [from, to] of [[sites.b, outside], [outside, sites.b]] as const) {
    const frames = travel(from, to)
    const sill = frames.find(p => p.x >= bWindow.sill.x0 && p.x <= bWindow.sill.x1 && p.z < m(105))
    assert.ok(sill && sill.y >= bWindow.sill.top && sill.crouch > .5)
    assert.ok(frames.some(p => p.ground === 2.5 && p.y === p.ground))
  }

  const occupant = { position: { x: m(197), y: bWindow.sill.top, z: m(98) } }
  const detour = travel(sites.b, outside, [occupant])
  assert.ok(detour.some(p => p.z > m(160)))
  assert.ok(detour.every(p => p.air === 0))
})

test('a ledge is a one-way route that a bot steps off, even past a ledge on the way down', () => {
  const yard = block('paving', -8, -3, 14, 3, -1, 0)
  const balcony = block('deck', -8, -3, 0, 3, 2.7, 3)
  const cart = block('crate', 0, -1.5, 1.6, 1.5, 0, 1.5)
  const world = [yard, balcony, cart]
  const graph = new Navigation(world, [yard, balcony])
  const top = { x: -4, y: 3, z: 0 }, bottom = { x: 7, y: 0, z: 0 }
  assert.equal(graph.route(top, bottom), undefined)
  graph.linkDrop({ x: -1, y: 3, z: 0 }, { x: 3.2, y: 0, z: 0 })
  assert.equal(graph.route(bottom, top), undefined)

  const agent = new Walker(top, { map: graph, posts: [bottom], first: 0 })
  let crossed = false
  for (let i = 0; i < 9 / tick; i++) {
    agent.step(world, [], { investigate: bottom, reload: 0 })
    crossed ||= agent.crossing
  }
  assert.ok(crossed && !agent.crossing)
  assert.ok(Math.hypot(agent.current.x - bottom.x, agent.current.y) < .5)
})

test('bots join a stair at its ends instead of cutting across the side of its treads', () => {
  const yard = block('paving', -6, -6, 0, 6, -1, 0), beside = block('paving', 0, 1.5, 4, 6, -1, 0)
  const landing = block('paving', 4, -6, 9, 6, -1, 1)
  const bed = { ...block('paving', 0, -1.5, 4, 1.5, -1, 0), dx: .25 }
  const treads = Array.from({ length: 6 }, (_, i) => block('step', i * 4 / 6, -1.5, (i + 1) * 4 / 6, 1.5, -.01, (i + 1) / 6))
  const floors = [yard, beside, landing, bed]
  const graph = new Navigation(floors, floors, { flights: [bed] })
  const start = { x: 2.4, y: 0, z: 4 }, goal = { x: 7, y: 1, z: 0 }
  const agent = new Walker(start, { map: graph, posts: [goal], first: 0 })
  for (let i = 0; i < 9 / tick; i++) agent.step([...floors, ...treads], [], { investigate: goal, reload: 0 })
  assert.ok(Math.hypot(agent.current.x - goal.x, agent.current.y - goal.y, agent.current.z - goal.z) < .5)
})

test('a bot crouches through a low passage, but walks round when that is not much further', () => {
  const road = block('paving', -8, -6, 8, 3, -1, 0)
  const tunnel = [block('wall', -3, -6, 3, -.8, 0, 3), block('wall', -3, .8, 3, 3, 0, 3), block('deck', -3, -.8, 3, .8, 1.3, 3)]
  const world = [road, ...tunnel]
  const start = { x: -6, y: 0, z: 0 }, goal = { x: 6, y: 0, z: 0 }
  assert.equal(new Navigation(world, [road]).route(start, goal), undefined)
  const graph = new Navigation(world, [road], { crawlways: [road] })
  assert.ok(graph.route(start, goal)!.some(p => p.crouch))

  const agent = new Walker(start, { map: graph, posts: [goal], first: 0 })
  let inside = 0
  for (let i = 0; i < 14 / tick; i++) {
    agent.step(world, [], { investigate: goal, reload: 0 })
    if (Math.abs(agent.current.x) > 3) continue
    inside++
    assert.ok(agent.body.height < 1.3 + 1e-6)
  }
  assert.ok(inside && Math.abs(agent.current.x - goal.x) < .5 && agent.current.crouch === 0)

  const bypass = block('paving', -8, 3, 8, 6, -1, 0)
  const open = new Navigation([...world, bypass], [road, bypass], { crawlways: [road] })
  assert.ok(!open.route(start, goal)!.some(p => p.crouch))
})

test('both team choices deploy ten separated fighters on playable ground and send nine bots into the map', () => {
  for (const side of ['attacker', 'defender'] as const) {
    const game = emberhaltRound(map, side, 1)
    assert.equal(game.human.team, side)
    assert.equal(game.bots.length, 9)
    assert.equal(game.living('attacker'), 5)
    assert.equal(game.living('defender'), 5)
    assert.equal(game.bots.filter(b => b.team === side).length, 4)
    const positions = [game.player.position, ...game.bots.map(b => b.position)]
    for (const p of positions) {
      assert.ok(Math.abs(floorAt(solids, p, .24) - p.y) < 1e-9)
      assert.ok(ceilingAt(solids, p) >= p.y + 1.78)
      assert.ok(positions.every(q => p === q || Math.hypot(p.x - q.x, p.z - q.z) >= 2 * radius))
    }
    const before = game.bots.map(b => ({ ...b.position }))
    for (let i = 0; i < 2 / tick; i++) game.step(idle)
    game.bots.forEach((bot, i) => {
      assert.ok(Math.hypot(bot.position.x - before[i]!.x, bot.position.z - before[i]!.z) > 1)
      if (bot.team === side) assert.ok(bot.onRadar)
    })
  }
})
