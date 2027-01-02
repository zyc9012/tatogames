import assert from 'node:assert/strict'
import { test } from 'node:test'

import { block } from '../src/maps/geometry.ts'
import { ak47, awp, desertEagle, m4a4, usp, type WeaponSpec } from '../src/simulation/firearm.ts'
import { runSpeed, tick } from '../src/simulation/player.ts'
import { direction } from '../src/simulation/recoil.ts'
import { Round, type Command } from '../src/simulation/round.ts'
import { equippedRound } from './loadout.ts'

const idle: Command = { forward: 0, right: 0, walk: false, crouch: false, jump: false, aim: false, fire: false, reload: false }
const trigger = { ...idle, fire: true }
const ground = block('paving', -50, -50, 50, 50, -1, 0)
const wall = block('wall', -50, -21, 50, -20, 0, 10)
const start = { x: 0, y: 0, z: 0, yaw: 0 }

// Centre samples isolate controllable recoil from dispersion on a 20 m wall.
function lane(spec: WeaponSpec = m4a4) {
  const game = equippedRound([ground, wall], [], start, 'attacker', () => 0)
  if (spec.slot === 'secondary') delete game.inventory.slots.primary
  game.inventory.issue(spec)
  return game
}
// How far shots stray from a rifle that is held still.
const steady = m4a4.handling.stand + m4a4.handling.spread

function advance(game: Round, ticks: number, input: Partial<Command> = {}) {
  const command = { ...idle, ...input }
  for (let index = 0; index < ticks; index++) game.step(command)
}

function near(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} differs from ${expected}`)
}

test('diagonal input cannot outrun a straight start and turning preserves lateral momentum', () => {
  const straight = lane()
  const diagonal = lane()
  for (let index = 0; index < 32; index++) {
    straight.step({ ...idle, forward: 1 })
    diagonal.step({ ...idle, right: 1, forward: 1 })
    near(diagonal.player.speed, straight.player.speed)
    assert.ok(straight.player.speed <= runSpeed + 1e-8)
  }

  near(straight.player.speed, runSpeed)
  const before = { ...straight.player.position }
  straight.step({ ...idle, right: 1 })
  assert.ok(straight.player.position.x > before.x && straight.player.position.z < before.z)
  assert.ok(straight.player.speed <= runSpeed)
})

test('opposing thrust brakes sooner than coasting; holding it carries the player through zero', () => {
  const coast = lane()
  const reverse = lane()
  const turn = lane()
  for (const game of [coast, reverse, turn]) advance(game, 32, { right: 1 })
  const origin = coast.player.position.x
  turn.player.look(Math.PI, 0)

  // The same world-space force from a different key/camera combination
  // must produce the same braking and accuracy throughout the reversal.
  let narrowest = reverse.spread
  for (let index = 0; index < 8; index++) {
    coast.step(idle)
    reverse.step({ ...idle, right: -1 })
    turn.step({ ...idle, right: 1 })
    near(reverse.player.speed, turn.player.speed)
    near(reverse.spread, turn.spread)
    narrowest = Math.min(narrowest, reverse.spread)
  }

  assert.ok(reverse.player.position.x > origin && reverse.player.position.x < coast.player.position.x)
  near(narrowest, steady)
  assert.ok(coast.spread > .05)
  advance(reverse, 16, { right: -1 })
  advance(coast, 16)
  assert.ok(reverse.player.position.x < origin && reverse.spread > .1)
  near(coast.spread, steady)
})

test('spread uses post-collision velocity, not held movement keys', () => {
  const game = lane()
  advance(game, 4 / tick, { forward: 1 })
  near(game.player.speed, 0)
  near(game.spread, steady)
  advance(game, 16, { forward: 1, right: 1 })
  assert.ok(game.player.position.x > 0 && game.spread > steady)
})

test('coasting in air keeps launch velocity while steering has limited authority', () => {
  const coast = lane()
  const steer = lane()
  for (const game of [coast, steer]) {
    advance(game, 32, { right: 1 })
    game.step({ ...idle, right: 1, jump: true })
  }

  const launch = coast.player.position.x
  advance(coast, 24, { crouch: true, aim: true })
  advance(steer, 24, { right: -1 })
  assert.ok(!coast.player.grounded && !steer.player.grounded)
  near(coast.player.position.x - launch, runSpeed * 24 * tick)
  assert.ok(steer.player.position.x > launch && steer.player.speed < coast.player.speed)
  assert.ok(coast.spread > .05)
})

test('a landing leaves a settling penalty proportional to impact, not a perfect first shot', () => {
  const jump = lane()
  const drop = lane()
  drop.player.position.y = .32
  jump.step({ ...idle, jump: true })
  drop.step(idle)
  for (const game of [jump, drop]) {
    assert.ok(!game.player.grounded && game.spread > .09)
    for (let index = 0; index < 1 / tick && !game.player.grounded; index++) game.step(idle)
    assert.ok(game.player.grounded && game.spread > .09)
  }

  assert.ok(jump.spread > drop.spread)
  const landing = jump.spread
  advance(jump, 6)
  assert.ok(jump.spread > steady && jump.spread < landing)
  // A tenth is left after the time that the rifle takes to recover.
  advance(jump, Math.round(m4a4.handling.recovery[1] / tick) - 6)
  assert.ok(Math.abs(jump.spread - steady - (landing - steady) / 10) < .002)
  advance(jump, 2 / tick)
  near(jump.spread, steady)
})

test('the plane that shots stray on stays round even when aiming almost vertically', () => {
  const yaw = .78
  const pitch = 1.45
  const axis = direction(yaw, pitch, 0, 0)
  for (const radius of [0, .03, .065]) for (const turn of [0, 1, 2, 3].map(k => k * Math.PI / 2)) {
    const ray = direction(yaw, pitch, radius * Math.cos(turn), radius * Math.sin(turn))
    near(Math.hypot(ray.x, ray.y, ray.z), 1)
    near(ray.x * axis.x + ray.y * axis.y + ray.z * axis.z, 1 / Math.hypot(1, radius))
  }
})

// Where the bullets of a spray strike, in degrees to the right and up.
function spray(spec: WeaponSpec) {
  const game = lane(spec), { x, y } = game.player.eye, marks: { x: number, y: number, view: number }[] = []
  for (let i = 0; i < 4 / tick && game.ammo; i++) {
    const shot = game.step(trigger), degrees = (v: number) => Math.atan(v / 20) * 180 / Math.PI
    if (shot) marks.push({ x: degrees(shot.end.x - x), y: degrees(shot.end.y - y), view: game.pitch * 180 / Math.PI })
  }
  return marks
}

test('the rifles spray the way that players of CS2 know by heart', () => {
  // The AK-47 climbs almost straight for eight shots, then swings right, left
  // and right again. The M4A4 does the same lower and later.
  for (const [spec, top, turns] of [
    [ak47, 11.8, [[7, -1.8], [14, 4.6], [19, -2.8], [29, 3.7]]], [m4a4, 9.5, [[6, .7], [9, -2.1], [18, 4.5], [29, -1.1]]],
  ] as const) {
    const marks = spray(spec)
    assert.equal(marks.length, 30)
    assert.ok(Math.abs(Math.max(...marks.map(m => m.y)) - top) < .2, spec.name)
    for (const [i, x] of turns) assert.ok(Math.abs(marks[i]!.x - x) < .25, `${spec.name}, shot ${i + 1}: ${marks[i]!.x}`)
    assert.deepEqual(spray(spec), marks)
    // The view climbs less than half as far, so bullets strike above the crosshair.
    assert.ok(marks[9]!.view > .4 * marks[9]!.y && marks[9]!.view < .75 * marks[9]!.y)
  }
})

test('looking down compensates the next shot without reducing recoil or dispersion', () => {
  const free = lane()
  const corrected = lane()
  const centre = free.player.eye.y
  for (const game of [free, corrected]) {
    for (let shots = 0; shots < 4;) if (game.step(trigger)) shots++
    while (game.time - game.inventory.active!.lastShot < m4a4.interval - tick) game.step(idle)
    assert.ok(game.pitch > 0 && game.human.recoil.muzzle.pitch > game.pitch)
  }

  const { view, muzzle } = corrected.human.recoil
  corrected.player.look(0, -muzzle.pitch)
  near(corrected.pitch - corrected.player.pitch, view.pitch)
  const high = free.step(trigger)!.end.y - centre
  const adjusted = corrected.step(trigger)!.end.y - centre
  assert.ok(high > 1 && Math.abs(adjusted) < .15, `${high} and ${adjusted}`)
  near(corrected.spread, free.spread)
  advance(corrected, 2 / tick)
  near(corrected.pitch, corrected.player.pitch)
  assert.ok(corrected.pitch < 0)
})

test('a fully settled tap leaves no residual impulse for the next tap', () => {
  const game = lane()
  function tap() {
    assert.ok(game.step(trigger))
    const response: number[] = []
    for (let index = 0; index < 2 / tick; index++) {
      game.step(idle)
      response.push(game.pitch)
      if (!game.pitch && !game.yaw && game.spread === steady) return response
    }
    assert.fail('The rifle did not settle after a single shot')
  }

  const first = tap()
  assert.deepEqual(tap(), first)
})

test('identical shot times produce identical recoil for taps and holds', () => {
  const held = lane()
  const tapped = lane()
  for (let index = 0; index < 3 / tick; index++) {
    const shot = held.step(trigger)
    assert.deepEqual(tapped.step(shot ? trigger : idle), shot)
  }

  assert.equal(held.shots, 30)
  advance(held, 3 / tick)
  near(held.yaw, 0)
  near(held.pitch, 0)
  near(held.spread, steady)
  assert.deepEqual(held.step(trigger), lane().step(trigger))
})

test('sustained fire strays further than short bursts, and crouching steadies both', () => {
  const burst = lane()
  const crouched = lane()
  const long = lane()
  advance(crouched, 32, { crouch: true })
  advance(crouched, 16, { crouch: true, fire: true })
  advance(burst, 16, { fire: true })
  advance(long, 64, { fire: true })
  assert.equal(burst.shots, 3)
  assert.ok(crouched.spread < burst.spread && burst.spread < long.spread)
  near(crouched.pitch, burst.pitch)
  assert.ok(burst.pitch < long.pitch)
})

test('each gun pays for moving and for hurried shots as much as in CS2', () => {
  const settled = (spec: WeaponSpec, input: Partial<Command> = {}) => {
    const game = lane(spec)
    advance(game, 64, { forward: 0, ...input })
    return game
  }
  for (const spec of [ak47, m4a4, usp, desertEagle]) {
    const ways = [{}, { crouch: true }, { crouch: true, forward: 1 }, { walk: true, forward: 1 }, { forward: 1 }]
    const [still, crouch, creep, walk, run] = ways.map(input => settled(spec, input).spread) as [number, number, number, number, number]
    assert.ok(crouch < still && Math.abs(creep - crouch) < 1e-6 && still < walk && walk < run, spec.name)
    near(run, spec.handling.stand + spec.handling.move + spec.handling.spread)
  }

  // A scope steadies the AWP once the hands have settled behind it.
  const sniper = lane(awp)
  advance(sniper, 32)
  const hip = sniper.spread
  sniper.step({ ...idle, aimPressed: true })
  advance(sniper, 10)
  assert.ok(sniper.scoped && sniper.spread < hip && sniper.spread > .02)
  advance(sniper, 64)
  assert.ok(sniper.spread < .003)

  // Two quick shots from the heavy pistol hardly go to the same place.
  const pistol = lane(desertEagle)
  assert.ok(pistol.step({ ...trigger, firePressed: true }))
  while (pistol.time < desertEagle.interval) pistol.step(idle)
  assert.ok(pistol.spread > .03)
  advance(pistol, 1.6 / tick)
  assert.ok(pistol.spread < .008)
})
