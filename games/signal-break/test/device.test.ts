import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Navigation } from '../src/ai/navigation.ts'
import { block } from '../src/maps/geometry.ts'
import { sites } from '../src/maps/emberhalt/layout.ts'
import { emberhaltNavigation, emberhaltRound } from '../src/maps/emberhalt/navigation.ts'
import { defuseTime, Device, deviceTime, plantTime } from '../src/simulation/device.ts'
import { Fighter, opposite, type Team } from '../src/simulation/fighter.ts'
import { deviceDrawTime } from '../src/simulation/inventory.ts'
import { knifeRunSpeed } from '../src/simulation/knife.ts'
import { Match } from '../src/simulation/match.ts'
import { Player, tick } from '../src/simulation/player.ts'
import { Round } from '../src/simulation/round.ts'
import { equippedRound } from './loadout.ts'
import { twoSites } from './sites.ts'

const idle = { forward: 0, right: 0, crouch: false, walk: false, jump: false, fire: false, aim: false, reload: false }
const use = { ...idle, use: true }
const trigger = { ...idle, fire: true }
const drawn = Math.ceil(deviceDrawTime / tick)
const halt = emberhaltNavigation()
const floor = block('paving', -12, -12, 12, 12, -1, 0)
const wall = block('wall', .4, -12, .5, 12, 0, 3)
const world = [floor, wall]
const map = new Navigation(world, [floor])
const origin = { x: 0, y: 0, z: 0, yaw: 0 }
const field = twoSites(map, origin, { ...origin, z: -8 }, 2)
const post = { at: origin, look: { ...origin, y: 1.4 } }
const operation = {
  ...field, attack: 'a' as const, approaches: [post], defense: [post],
  relief: { a: post, b: post }, cover: { a: [post], b: [post] },
}

function fighter(team: Team, x: number) {
  return new Fighter(team, new Player({ ...origin, x }))
}

test('only the carrier can plant on the correct floor and letting go resets the entire hold', () => {
  for (const [point, input] of [[sites.a, use], [sites.b, trigger]] as const) {
    const game = emberhaltRound(halt, 'attacker', 1)
    const device = game.device!
    game.step({ ...idle, action: 'device' })
    for (let i = 0; i < drawn; i++) game.step(input)
    assert.equal(device.operator, undefined)
    assert.equal(game.misplaced, input === trigger ? game.time : -Infinity)
    Object.assign(game.player.position, point)
    assert.equal(device.siteAt({ ...point, y: point.y - 1.65 }), undefined)
    assert.equal(device.siteAt({ ...point, x: point.x + 6 }), undefined)
    assert.equal(device.action(game.bots[0]!), undefined)
    for (let i = 0; i < 12; i++) game.step(input)
    assert.equal(device.operator, game.human)
    assert.equal(device.elapsed, 12 * tick)
    game.step(idle)
    assert.equal(device.elapsed, 0)
    assert.ok(game.inventory.device)
  }
})

test('a court takes the device anywhere on its ground and steps, but not on top of its goods', () => {
  const court = [[-6, -5], [6, -5], [6, 3], [4, 5], [-6, 5]] as const
  const terrain = [...world, block('crate', -4, -1, -2, 1, 0, .8)]
  const carrier = fighter('attacker', 0)
  const areas = { a: court, b: [[-9, -9], [-8, -9], [-8, -8]] } as const
  const device = new Device(terrain, { ...field, map: new Navigation(terrain, [floor]), areas }, carrier)
  for (const [x, z, y, site] of [[-5.9, -4.9, 0, 'a'], [5.9, 2.9, 0, 'a'], [3.9, 4.9, 0, 'a'], [5.9, 4.9, 0, undefined],
    [6.1, 0, 0, undefined], [3, 0, .24, 'a'], [-3, 0, .8, undefined], [3, 0, 3, undefined]] as const) {
    assert.equal(device.siteAt({ x, y, z }), site, `${x}, ${z}`)
  }
})

test('the key takes the device out from behind a gun, roots the planter and puts it away when released', () => {
  const game = equippedRound(world, [], origin, 'attacker', Math.random, operation)
  const { inventory, player } = game, device = game.device!
  const rifle = inventory.active!
  for (let i = 0; i < 20; i++) game.step({ ...idle, fire: true, forward: 1 })
  game.step({ ...idle, reload: true })
  assert.ok(inventory.reload && game.spread > 0 && player.speed > 4)
  const way = { ...use, forward: 1, right: 1, jump: true }
  for (let i = 0; i < 64; i++) game.step(way)
  assert.ok(inventory.device && !inventory.reload && !player.speed && player.grounded)
  assert.equal(device.operator, game.human)
  assert.ok(device.elapsed > .3)
  const { z } = player.position
  game.step({ ...idle, forward: 1 })
  assert.equal(device.elapsed, 0)
  assert.equal(inventory.active, rifle)
  assert.ok(player.position.z < z)

  // Firing the gun takes precedence over the key. Choosing other gear breaks off.
  for (let i = 0; i < 64; i++) game.step(idle)
  assert.ok(game.step({ ...use, fire: true }))
  assert.ok(!inventory.device)
  for (let i = 0; i < drawn + 2; i++) game.step(use)
  assert.ok(device.elapsed)
  game.step({ ...use, action: 'knife' })
  assert.equal(device.elapsed, 0)
  assert.ok(inventory.knife)
})

test('the device is carried in the hands like a knife, thrown ahead and only armed with a fresh hold', () => {
  const game = equippedRound(world, [], { ...origin, z: 5 }, 'attacker', Math.random, operation)
  const { inventory, player } = game, device = game.device!
  game.step({ ...idle, action: 'device' })
  for (let i = 0; i < 40; i++) game.step({ ...idle, right: -1, aim: true, reload: true })
  assert.ok(Math.abs(player.speed - knifeRunSpeed) < 1e-8)
  for (let i = 0; i < 20; i++) game.step(idle)
  const { x } = player.position
  game.step({ ...idle, action: 'drop' })
  assert.ok(device.state.kind === 'dropped')
  const { flight, access } = device.state
  assert.ok(flight.flying && device.position.y > 1 && flight.end?.y === 0 && map.canStand(access))
  assert.ok(Math.abs(flight.end.x - x) < .5 && player.position.z - flight.end.z > 4.5)
  assert.equal(inventory.active?.spec.slot, 'primary')
  game.step({ ...idle, action: 'device' })
  assert.ok(inventory.active)

  // Picking it up leaves the gun in the hands.
  for (let i = 0; i < 1.5 / tick && device.state.kind === 'dropped'; i++) game.step({ ...idle, forward: 1 })
  assert.ok(device.state.kind === 'carried' && device.state.carrier === game.human)
  assert.ok(inventory.active)
  player.position.x = player.position.z = 0
  game.step({ ...idle, action: 'device' })
  for (let i = 0; i < plantTime / tick + drawn - 2; i++) game.step(trigger)
  assert.equal(device.state.kind, 'carried')
  game.step(trigger)
  assert.equal(device.state.kind, 'armed')
  assert.ok(!inventory.device && inventory.active)

  // The press that planted it does not go on to fire the gun.
  for (let i = 0; i < 80; i++) game.step(trigger)
  assert.ok(inventory.ready && !game.shots)
  game.step(idle)
  assert.ok(game.step(trigger))
})

test('the device goes a step ahead of its planter, clear of walls, and defenders still find a way to it', () => {
  const planter = fighter('attacker', .05), device = new Device(world, field, planter)
  const ahead = (yaw: number) => {
    planter.body.yaw = yaw
    const { x, y, z } = device.spot(planter)
    assert.equal(y, 0)
    return [x - planter.position.x, z - planter.position.z] as const
  }
  assert.ok(Math.abs(ahead(0)[1] + .34) < 1e-9 && Math.abs(ahead(-Math.PI / 2)[0] + .34) < 1e-9)
  // The face of the wall is at .4. A handle can touch it before the back does.
  for (const yaw of [1, 1.3, Math.PI / 2, 2]) assert.ok(.35 - ahead(yaw)[0] > .15, String(yaw))
  planter.position.x = -11.9
  assert.deepEqual(ahead(-Math.PI / 2), [0, 0])

  planter.position.x = .05
  planter.body.yaw = Math.PI / 2
  planter.inventory.equip('device')
  planter.inventory.draw = 0
  for (let i = 0; i < plantTime / tick; i++) device.step(i * tick, [planter], planter, false)
  assert.ok(device.state.kind === 'armed' && !map.canStand(device.position))
  assert.ok(Number.isFinite(map.walkingDistance({ x: -6, y: 0, z: 3 }, device.state.access)))
  assert.equal(device.action(fighter('defender', -.5)), 'defuse')
})

test('the carrier must leave before recovery, and a device that is lost on a crate never stays up there', () => {
  const crate = block('crate', -9, -3, -2, 3, 0, 1)
  const terrain = [...world, crate]
  const carrier = fighter('attacker', 0)
  const device = new Device(terrain, { ...field, map: new Navigation(terrain, [floor]) }, carrier)
  const step = (times = 1, release = false) => { for (let i = 0; i < times; i++) device.step(tick, [carrier], undefined, release && !i) }
  // It bounces off a wall and ends at the feet.
  carrier.body.yaw = Math.PI / 2
  step(128, true)
  assert.ok(device.state.kind === 'dropped' && !device.state.flight.flying && Math.abs(device.position.x) < 1)
  carrier.position.z = 3
  step()
  carrier.position.z = 0
  step()
  assert.equal(device.signal, 'recover')
  carrier.position.x = -1
  step()

  // Whoever throws it from the edge of the crate gets it down, but not from
  // the middle, and neither does whoever falls there.
  const top = (x: number) => Object.assign(carrier.position, { x, y: 1, z: 0 })
  top(-2.5)
  step(128, true)
  assert.ok(device.state.kind === 'dropped' && device.position.y === 0 && device.position.x > -2)
  top(-1).y = 0
  step(2)
  assert.equal(device.state.kind, 'carried')
  // Nor does it leave the map.
  Object.assign(carrier.position, { x: 5, z: -11.5 })
  carrier.body.yaw = 0
  step(128, true)
  assert.ok(device.state.kind === 'dropped' && device.position.z >= -12 && !device.position.y)
  carrier.position.z = -6
  step()
  Object.assign(carrier.position, device.position)
  step()
  assert.equal(device.signal, 'recover')
  top(-1).y = 0
  step()
  top(-5.5)
  carrier.takeBlast(300)
  step()
  assert.deepEqual(device.position, { x: -1, y: 0, z: 0 })
})

test('an attacker catches the disruptor out of the air, but a defender lets it pass', () => {
  for (const team of ['attacker', 'defender'] as const) {
    const carrier = fighter('attacker', -2), other = fighter(team, -2)
    other.position.z = -3
    const device = new Device(world, field, carrier), squad = [carrier, other].filter(f => f.team === 'attacker')
    device.step(tick, squad, undefined, true)
    assert.ok(device.state.kind === 'dropped')
    const { flight } = device.state
    for (let i = 0; i < 128 && device.state.kind === 'dropped' && flight.flying; i++) device.step(tick, squad, undefined, false)
    assert.equal(device.state.kind === 'carried' && device.state.carrier === other, team === 'attacker')
    assert.equal(flight.flying, team === 'attacker')
  }
})

test('the last planting tick cannot survive a knockout or transfer progress through a wall', () => {
  const carrier = fighter('attacker', 0), ally = fighter('attacker', .9), defender = fighter('defender', -.5)
  const device = new Device(world, field, carrier)
  const squad = [carrier, ally]
  carrier.inventory.equip('device')
  carrier.inventory.draw = 0
  for (let i = 1; i < plantTime / tick; i++) device.step(i * tick, squad, carrier, false)
  assert.ok(device.elapsed > plantTime - 2 * tick)
  carrier.takeBlast(300)
  device.step(plantTime, squad, carrier, false)
  assert.equal(device.state.kind, 'dropped')
  assert.equal(device.elapsed, 0)
  for (let i = 0; i < 64; i++) device.step(plantTime + tick, [...squad, defender], defender, false)
  assert.equal(device.state.kind, 'dropped')
  Object.assign(ally.position, { x: -.8, z: device.position.z })
  device.step(plantTime + 2 * tick, squad, ally, false)
  assert.equal(device.signal, 'recover')
  assert.equal(device.action(ally), 'plant')
  assert.equal(device.elapsed, 0)
})

test('a teammate recovers a handoff and plants at Emberhalt without taking the equipped gun', () => {
  const game = emberhaltRound(halt, 'attacker', 1)
  game.step({ ...idle, action: 'device' })
  game.step({ ...idle, action: 'drop' })
  assert.equal(game.device!.state.kind, 'dropped')
  for (let i = 0; i < 2 / tick; i++) game.step(idle)
  const state = game.device!.state
  assert.ok(state.kind === 'carried' && state.carrier !== game.human && state.carrier.team === 'attacker')
  assert.ok(game.inventory.active)
  assert.equal(game.drops.length, 0)

  for (let i = 0; i < 60 / tick && game.device!.state.kind !== 'armed'; i++) {
    game.step(idle)
    if (game.device!.operator) assert.ok(!game.gunfire.some(f => f.shooter === game.device!.operator))
  }
  assert.equal(game.device!.state.kind, 'armed')
})

function planted() {
  const assignment = { map, posts: [origin], first: 0 }
  const match = new Match('defender', side => new Round(world, [{ ...origin, slot: 0, team: opposite(side), assignment }],
    { ...origin, x: .9 }, side, Math.random, operation))
  while (match.phase === 'ready') match.step(idle)
  match.remaining = plantTime + drawn * tick
  for (let i = 0; i < plantTime / tick + drawn; i++) match.step(idle)
  assert.equal(match.round.device!.state.kind, 'armed')
  assert.equal(match.phase, 'live')
  assert.equal(match.remaining, deviceTime)
  match.round.bots[0]!.takeBlast(300)
  return match
}

test('timeout releases an operator immediately and a late hold cannot plant or trigger a second result', () => {
  const behindWall = { ...origin, x: .9 }
  const assignment = { map, posts: [behindWall], first: 0 }
  const match = new Match('attacker', side => new Round(world, [
    { ...behindWall, slot: 0, team: opposite(side), assignment },
  ], origin, side, Math.random, operation))
  const device = match.round.device!
  match.deploy()
  match.remaining = plantTime + (drawn - 1) * tick
  while (match.remaining > tick) match.step(use)
  assert.equal(device.operator, match.round.human)
  match.step(use)
  assert.equal(match.result?.reason, 'timeout')
  assert.equal(device.operator, undefined)
  assert.equal(device.elapsed, 0)
  for (let i = 0; i < 2 / tick; i++) match.step(use)
  assert.ok(match.step({ ...use, fire: true }))
  assert.equal(device.state.kind, 'carried')
  assert.equal(device.operator, undefined)
  assert.equal(device.signal, undefined)
  assert.deepEqual(match.score, { allies: 0, enemies: 1 })
})

test('a second defender must start a fresh disarm rather than inheriting the first hold', () => {
  const { round } = planted()
  const { device, human } = round
  human.position.x = -.8
  for (let i = 0; i < 2 / tick; i++) round.step(use)
  assert.equal(device!.elapsed, 2)
  const other = fighter('defender', -.6)
  device!.step(round.time + tick, [], other, false)
  assert.equal(device!.operator, other)
  assert.equal(device!.elapsed, tick)
})

test('a live device outlasts the attackers and a broken defuse cannot be resumed or finished through cover', () => {
  const match = planted()
  const { device, human } = match.round
  match.step(use)
  assert.equal(device!.operator, undefined)
  human.position.x = -.8
  for (let i = 0; i < defuseTime / tick - 1; i++) match.step(use)
  assert.equal(device!.operator, human)
  match.step(idle)
  assert.equal(device!.elapsed, 0)
  for (let i = 0; i < defuseTime / tick; i++) match.step(use)
  assert.deepEqual(match.result, { winner: 'allies', side: 'defender', reason: 'defused' })
  assert.equal(match.score.allies, 1)
  while (match.phase === 'between') match.step(idle)
  assert.equal(match.round.device!.state.kind, 'carried')
  assert.equal(match.round.device!.operator, undefined)
})

test('the exact deadline is a successful defuse; starting one tick later detonates only once', () => {
  for (const delay of [0, 1]) {
    const match = planted()
    match.round.human.position.x = -.75
    for (let i = 0; i < deviceTime / tick; i++) {
      match.step(i >= (deviceTime - defuseTime) / tick + delay ? use : idle)
      if (i + 1 < deviceTime / tick) assert.equal(match.phase, 'live')
    }
    assert.equal(match.result?.reason, delay ? 'detonated' : 'defused')
    assert.equal(match.result?.side, delay ? 'attacker' : 'defender')
    assert.equal(match.round.human.income, delay ? 2100 : 3550)
    assert.equal(match.round.bots[0]!.income, delay ? 3550 : 2400)
    assert.equal(match.round.device!.signal, match.result?.reason)
    match.step(idle)
    assert.equal(match.round.device!.signal, undefined)
    assert.equal(match.score.allies + match.score.enemies, 1)
  }
})

test('Emberhalt defenders physically retake both sites after the entire attacking squad falls', () => {
  // Approaching this side of A sends the retaker across the lip of the Long ramp.
  const nearCargo = { ...sites.a, x: sites.a.x + .85, z: sites.a.z + .85 }
  for (const point of [sites.a, nearCargo, sites.b]) {
    const match = new Match('attacker', (side, n) => emberhaltRound(halt, side, n))
    while (match.phase === 'ready') match.step(idle)
    // The exposed cargo position takes fire before the retake starts.
    match.round.human.health = 400
    const { player, squads, device } = match.round
    Object.assign(player.position, point)
    for (let i = 0; i < plantTime / tick + drawn; i++) match.step(use)
    assert.equal(device!.state.kind, 'armed')
    for (const attacker of squads.attacker) attacker.takeBlast(300)
    let ticks = 0
    for (let i = 0; i < deviceTime / tick && !match.result; i++) {
      match.step(idle)
      if (device!.operator) {
        assert.equal(device!.operator.team, 'defender')
        assert.ok(device!.action(device!.operator))
        ticks++
      }
    }
    assert.ok(ticks >= defuseTime / tick - 1)
    assert.equal(match.result?.reason, 'defused')
  }
})
