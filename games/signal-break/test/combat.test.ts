import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Difficulty } from '../src/ai/difficulty.ts'
import { Navigation } from '../src/ai/navigation.ts'
import { heard, sight } from '../src/ai/perception.ts'
import { block, made, type Material, type Solid } from '../src/maps/geometry.ts'
import { ak47 } from '../src/simulation/firearm.ts'
import { Grenade, smokeDuration } from '../src/simulation/grenades.ts'
import { tick } from '../src/simulation/player.ts'
import { Round } from '../src/simulation/round.ts'
import { obscured, smokeClouds } from '../src/simulation/smoke.ts'
import { equippedRound } from './loadout.ts'

const idle = { forward: 0, right: 0, crouch: false, walk: false, jump: false, aim: false, fire: false, reload: false }
const floor = block('paving', -12, -17, 12, 17, -1, 0)
const start = { x: 0, y: 0, z: 8, yaw: 0 }
const eye = { x: 0, y: 1.61, z: 0 }

function encounter(facing: 1 | -1 = 1, cover: Solid[] = [], random = () => 0) {
  const world = [floor, ...cover]
  const assignment = { map: new Navigation(world, [floor]), posts: [{ x: 0, y: 0, z: 14 * facing }], first: 0 }
  const game = equippedRound(world, [{ x: 0, y: 0, z: 0, team: 'defender', slot: 0, assignment }], start, 'attacker', random)
  const target = game.bots[0]!
  return { game, target, guard: target.guard, walker: target.walker }
}

function advance(game: Round, seconds: number) {
  for (let i = 0; i < seconds / tick; i++) game.step(idle)
}

test('a guard uses the last round before drawing a knife, then draws and reloads after losing contact', () => {
  const { game, target, guard } = encounter()
  game.time = 5
  game.player.position.z = 1.28
  guard.gun.ammo = 1
  for (let i = 0; i < 64 && !game.gunfire.length; i++) {
    game.step(idle)
    assert.ok(!target.inventory.knife)
  }
  assert.equal(guard.gun.ammo, 0)
  game.step(idle)
  assert.ok(target.inventory.knife && target.inventory.draw > 0)
  for (let i = 0; i < 64 && !game.strikes.length; i++) game.step(idle)
  assert.equal(game.strikes[0]?.cut, 'stab')
  assert.equal(game.wound?.time, game.time)
  assert.equal(guard.order.reload, 0)

  game.player.position.z = 9
  target.blindUntil = game.time + 5
  for (let i = 0; i < 64 && target.inventory.knife; i++) game.step(idle)
  assert.equal(target.inventory.active, guard.gun)
  const duration = guard.gun.spec.drawTime + guard.gun.spec.reloadTime
  advance(game, duration - tick)
  assert.equal(guard.gun.ammo, 0)
  game.step(idle)
  assert.equal(guard.gun.ammo, guard.gun.spec.capacity)
})

test('an empty guard needs close visual contact and cannot stab through smoke or a flash', () => {
  for (const cause of ['smoke', 'flash']) {
    const { game, target, guard } = encounter()
    game.time = 5
    guard.gun.ammo = 0
    advance(game, .5)
    assert.ok(guard.order.reload && !target.inventory.knife)
    game.player.position.z = target.position.z + 1.2
    for (let i = 0; i < 64 && !target.inventory.swing; i++) game.step(idle)
    assert.ok(target.inventory.swing)
    if (cause === 'flash') target.blindUntil = game.time + 2
    else {
      const smoke = new Grenade({ kind: 'smoke', strength: 'underhand' }, game.human, [floor], 0)
      smoke.burst = game.time - 1
      Object.assign(smoke.position, target.position, { y: .055 })
      game.grenades.push(smoke)
    }
    // Check the contact itself. A searching guard can later walk close
    // enough that the short segment through the smoke is visible again.
    advance(game, .21875)
    assert.equal(game.strikes[0]?.cut, 'stab')
    assert.equal(game.strikes[0]?.impact, undefined)
    assert.equal(game.human.health, 100)
  }
})

test('a guard looks forward, aims at an exposed head, and loses sight when the player ducks', () => {
  const cover = [block('crate', -2, 6, 2, 6.5, 0, 1.45)]
  const target = { position: start, level: start.y, crouch: 0 }
  assert.equal(sight(cover, undefined, eye, Math.PI, 0, target), undefined)
  assert.equal(sight(cover, undefined, eye, 0, -1, target), undefined)
  assert.ok(sight(cover, undefined, eye, 0, 0, target)!.y > 1.45)
  target.crouch = 1
  assert.equal(sight(cover, undefined, eye, 0, 0, target), undefined)
  assert.ok(sight([], undefined, eye, 0, 0, target))
})

test('a crate below eye level still forces a guard to clear the rifle before firing', () => {
  const crate = block('crate', -1.4, 2.1, 1.4, 2.7, 0, 1.58)
  const world = [floor, crate]
  const assignment = { map: new Navigation(world, [floor]), posts: [{ x: 0, y: 0, z: 1.2 }], first: 0 }
  const game = new Round(world, [{ x: 0, y: 0, z: 0, team: 'defender', slot: 0, assignment }], start)
  for (let i = 0; i < 4 / tick && !game.gunfire.length; i++) game.step(idle)
  assert.ok(game.gunfire.length)
  assert.ok(Math.abs(game.gunfire[0]!.origin.x) > crate.x1)
})

test('a sprinting guard reports a contact before stopping but takes longer to line up a shot', () => {
  function opening(running: boolean) {
    const { game, target, guard } = encounter()
    game.time = 4
    if (running) {
      game.player.position.z = -8
      advance(game, .1875)
      game.player.position.z = target.position.z + 8
    }
    const start = game.time
    for (let i = 0; i < 1 / tick && !guard.sighting; i++) game.step(idle)
    assert.ok(guard.sighting)
    if (running) assert.ok(target.body.speed > 2)
    const spotted = game.time - start
    for (let i = 0; i < 2 / tick && !game.gunfire.length; i++) game.step(idle)
    assert.ok(game.gunfire.length && target.body.speed < .5)
    return { spotted, fired: game.time - start }
  }

  const held = opening(false), rush = opening(true)
  assert.equal(rush.spotted, held.spotted)
  assert.ok(rush.fired > held.fired + .2)
})

test('simultaneous bot duels do not always interrupt the squad deployed second', () => {
  const map = new Navigation([floor], [floor])
  const south = { x: 0, y: 0, z: 3 }, north = { ...south, z: -3 }
  const duel = [
    { ...south, team: 'attacker', slot: 0, assignment: { map, posts: [north], first: 0 } },
    { ...north, team: 'defender', slot: 0, assignment: { map, posts: [south], first: 0 } },
  ] as const
  const first = new Set<string>()
  for (const delay of [0, tick]) {
    const game = new Round([floor], duel, start)
    game.human.takeBlast(300)
    game.time = 10 + delay
    for (let i = 0; i < 2 / tick && !game.gunfire.length; i++) game.step(idle)
    assert.equal(game.gunfire.length, 1)
    const event = game.gunfire[0]!
    assert.ok(event.shot.wounds.length)
    first.add(event.shooter.team)
  }
  assert.equal(first.size, 2)
})

test('smoke occludes the visible segment, not rays above it, in front of it, or across a clipping wall', () => {
  const { game } = encounter()
  const smoke = new Grenade({ kind: 'smoke', strength: 'underhand' }, game.human, [floor], 0)
  Object.assign(smoke.position, { x: 0, y: .055, z: 4 })
  smoke.burst = 1
  const cloud = smokeClouds([smoke], 2)
  const end = game.player.eye
  assert.ok(obscured([], cloud, eye, end))
  assert.ok(obscured([], cloud, end, eye))
  assert.ok(!obscured([], cloud, eye, { ...eye, z: .5 }))
  assert.ok(!obscured([], cloud, { ...eye, y: 5 }, { ...end, y: 5 }))
  for (const t of [1, 1.06, 1 + smokeDuration - .04]) {
    assert.ok(!obscured([], smokeClouds([smoke], t), eye, end))
  }

  smoke.position.x = 1
  const beside = smokeClouds([smoke], 2)
  assert.ok(obscured([], beside, eye, end))
  assert.ok(!obscured([block('wall', .2, -1, .3, 10, 0, 4)], beside, eye, end))
})

test('running draws attention from behind but walking and crouching do not', () => {
  for (const style of ['run', 'walk', 'crouch']) {
    const { game, guard } = encounter(-1)
    for (let i = 0; i < 80 && !game.stepped; i++) {
      game.step({ ...idle, forward: 1, walk: style === 'walk', crouch: style === 'crouch' })
    }
    assert.ok(game.stepped)
    assert.equal(guard.state, style === 'run' ? 'search' : 'patrol')
    assert.equal(guard.gun.ammo, guard.gun.spec.capacity)
  }
})

test('a muffled shot gives a finite search location, not live coordinates or a shot through a wall', () => {
  const wall = block('wall', -12, 3, 12, 3.1, 0, 4)
  const step = { position: start, height: .32, radius: 15 }
  assert.ok(heard([], eye, [step]))
  assert.equal(heard([wall], eye, [step]), undefined)

  const { game, guard, walker } = encounter(-1, [wall])
  game.step({ ...idle, fire: true })
  assert.equal(guard.state, 'search')
  game.player.position.x = -7
  advance(game, .9)
  assert.equal(walker.goal.x, start.x)
  assert.equal(walker.goal.z, start.z)
  assert.equal(game.bots[0]!.onRadar, false)
  advance(game, 4)
  assert.equal(guard.state, 'patrol')
  assert.equal(guard.gun.ammo, guard.gun.spec.capacity)
  assert.equal(game.human.health, 100)
})

test('searching guards move to the last sighting instead of following a silent player behind cover', () => {
  const { game, guard, walker } = encounter(1, [block('wall', 1, 6, 11, 6.3, 0, 3)])
  advance(game, .5)
  assert.equal(guard.state, 'engage')
  const z = walker.current.z
  game.player.position.x = 5
  advance(game, 1)
  assert.equal(guard.state, 'search')
  assert.equal(walker.goal.x, 0)
  assert.equal(walker.goal.z, start.z)
  assert.ok(walker.current.z > z + 1)
  assert.equal(guard.gun.ammo, guard.gun.spec.capacity)
})

test('smoke interrupts an active burst and radar contact; reacquisition takes time', () => {
  const { game, guard, target } = encounter(1, [], () => assert.fail('Guard fire consumed player spread randomness'))
  for (let i = 0; i < 2 / tick && !game.gunfire.length; i++) game.step(idle)
  assert.ok(game.gunfire.length && game.time > 1)
  assert.ok(target.onRadar)
  const remaining = guard.gun.ammo
  const smoke = new Grenade({ kind: 'smoke', strength: 'underhand' }, game.human, [floor], 0)
  smoke.burst = game.time - 1
  Object.assign(smoke.position, { x: 0, y: .055, z: 4 })
  game.grenades.push(smoke)
  advance(game, .35)
  assert.equal(guard.state, 'search')
  assert.ok(!target.onRadar)
  assert.equal(guard.gun.ammo, remaining)
  smoke.burst = game.time - smokeDuration
  advance(game, .3)
  assert.ok(target.onRadar)
  assert.equal(guard.state, 'engage')
  assert.equal(guard.gun.ammo, remaining)
  advance(game, .5)
  assert.ok(guard.gun.ammo < remaining)
  assert.equal(game.shots, 0)
  assert.equal(game.hits, 0)
})

test('a flash at the fire boundary blinds the guard before the next round', () => {
  const { game, guard } = encounter()
  advance(game, 1.5)
  const flash = new Grenade({ kind: 'flash', strength: 'underhand' }, game.human, [floor], 0)
  Object.assign(flash.position, { x: 0, y: 1.5, z: 3 })
  game.grenades.push(flash)
  advance(game, 1)
  assert.equal(guard.state, 'blind')
  assert.equal(guard.gun.ammo, guard.gun.spec.capacity)
  advance(game, 3)
  assert.ok(guard.gun.ammo < guard.gun.spec.capacity)
})

test('an empty patrol rifle has to finish reloading before it can fire again', () => {
  const { game, guard } = encounter()
  guard.gun.ammo = 1
  advance(game, 1.75)
  assert.equal(guard.gun.ammo, 0)
  const last = guard.gun.lastShot
  advance(game, guard.gun.spec.reloadTime - .25)
  assert.equal(guard.gun.lastShot, last)
  assert.ok(guard.order.reload > .8)
  advance(game, .25)
  assert.ok(guard.gun.lastShot - last >= guard.gun.spec.reloadTime)
})

test('eliminated players cannot fire or respawn in the same round', () => {
  const { game } = encounter()
  advance(game, 12)
  assert.equal(game.human.health, 0)
  assert.ok(game.human.armor < 100)
  assert.equal(game.shots, 0)
  assert.equal(game.step({ ...idle, fire: true }), undefined)

  assert.equal(game.ammo, game.inventory.active!.spec.capacity)
})

test('bots fire a few rounds after someone who slips behind boards, but only by guesswork', () => {
  const post = { x: 0, y: 0, z: -11 }
  const hall = block('paving', -12, -24, 12, 12, -1, 0), map = new Navigation([hall], [hall])
  // Where the shots after a player who has gone behind a screen cross its line.
  function chase(seed: number, difficulty: Difficulty, material: Material, thickness: number, ally: boolean) {
    const guard = (slot: number, x: number, z: number) =>
      ({ ...post, x, z, slot, team: 'defender' as const, assignment: { map, posts: [post], first: 0, seed: seed + 50 * slot } })
    const screen = made(material, block('wall', .6, -1 - thickness, 6, -1, 0, 3))
    const game = new Round([hall, screen], ally ? [guard(0, 0, -11), guard(1, .9, -4)] : [guard(0, 0, -11)],
      { ...start, z: 0 }, 'attacker', Math.random, undefined, { allies: difficulty, enemies: difficulty })
    for (const [i, { walker, guard: watcher, inventory }] of game.bots.entries()) {
      inventory.issue(ak47)
      walker.current = { ...walker.current, yaw: 0 }
      walker.body.yaw = Math.PI
      watcher.order = { hold: true, reload: 0 }
      game.bots[i]!.blindUntil = i ? Infinity : 2
    }
    game.human.health = 1000
    for (let i = 0; i < 4 / tick && game.bots[0]!.guard.state !== 'engage'; i++) game.step(idle)
    for (let i = 0; i < 34; i++) game.step({ ...idle, right: Number(i >= 20) })

    // Nobody can know that the player has gone much further since.
    game.player.position.x = 5
    const shots: number[] = []
    for (let i = 0; i < 2 / tick; i++) {
      game.step(idle)
      for (const { direction } of game.gunfire) shots.push(direction.x / direction.z * -post.z)
    }
    return shots
  }
  const runs = (difficulty: Difficulty, material: Material = 'wood', thickness = .05, ally = false) =>
    Array.from({ length: 24 }, (_, seed) => chase(seed, difficulty, material, thickness, ally)).filter(shots => shots.length)

  const hard = runs('hard')
  assert.ok(hard.length > 12 && runs('easy').length < 8)
  for (const shots of hard) {
    assert.ok(shots.length < 7)
    for (const x of shots) assert.ok(x > 0 && x < 3, `aimed at ${x}`)
  }
  // Not at a wall that stops every round, nor past a teammate.
  assert.equal(runs('hard', 'brick', .6).length, 0)
  assert.equal(runs('hard', 'wood', .05, true).length, 0)
})
