import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Navigation } from '../src/ai/navigation.ts'
import { block } from '../src/maps/geometry.ts'
import { bridge, solids, starts } from '../src/maps/emberhalt/layout.ts'
import { m } from '../src/maps/emberhalt/plan.ts'
import { toss } from '../src/simulation/drops.ts'
import { ak47, awp, desertEagle, Firearm, m4a4, usp } from '../src/simulation/firearm.ts'
import { runSpeed, tick } from '../src/simulation/player.ts'
import { Round, type Command, type Shot } from '../src/simulation/round.ts'
import { equippedRound, killed, lying } from './loadout.ts'

const idle: Command = { forward: 0, right: 0, walk: false, crouch: false, jump: false, aim: false, fire: false, reload: false }
const trigger = { ...idle, fire: true }
const start = { x: 0, y: 0, z: 0, yaw: 0 }
const ground = block('paving', -20, -20, 20, 20, -1, 0)

function advance(game: Round, ticks: number, input = idle) {
  for (let index = 0; index < ticks; index++) game.step(input)
}

test('drawing blocks fire and reload until the first ready tick; held fire is not a pistol press', () => {
  const game = equippedRound([ground], [], start)
  const { inventory } = game
  const held = { ...trigger, aim: true, reload: true }
  assert.ok(game.step(trigger))
  game.step({ ...held, action: 'secondary' })
  advance(game, Math.ceil(usp.drawTime / tick) - 1, held)
  assert.ok(inventory.draw > 0)
  assert.equal(game.aim, 0)
  assert.equal(game.shots, 1)
  assert.equal(game.ammo, 12)
  game.step(held)
  assert.ok(inventory.ready && !game.aim)
  assert.equal(game.shots, 1)

  game.step({ ...trigger, action: 'primary' })
  advance(game, Math.ceil(m4a4.drawTime / tick) - 1, trigger)
  assert.equal(game.ammo, 29)
  assert.equal(game.step(trigger)?.weapon, 'M4A4')
  assert.equal(game.ammo, 28)
})

test('the USP fires six times a second at most, never for a held trigger', () => {
  const game = new Round([ground], [], start)
  for (let i = 0; i < 64; i++) {
    const shot = game.step({ ...trigger, firePressed: true })
    assert.equal(!!shot, i % 11 === 0)
  }
  advance(game, 32, trigger)
  assert.equal(game.shots, 6)
  assert.equal(game.ammo, 6)
})

test('secondary input never zooms, slows or steadies the pistols or automatic rifles', () => {
  for (const spec of [usp, desertEagle, m4a4, ak47]) {
    const [game, other] = [true, false].map(aim => {
      const game = new Round([ground], [], start)
      game.inventory.issue(spec)
      advance(game, 24, { ...idle, forward: 1, aim })
      return game
    }) as [Round, Round]
    assert.equal(game.aim, 0)
    assert.ok(Math.abs(game.player.speed - runSpeed) < 1e-6)
    assert.equal(game.spread, other.spread)
  }
})

test('AWP presses cycle through two zoom levels and off; holding does not repeat or change movement', () => {
  const game = new Round([ground], [], start)
  game.inventory.issue(awp)
  const walk = { ...idle, forward: 1 }
  advance(game, 24, { ...walk, aim: true })
  advance(game, 2 / tick, walk)
  assert.ok(game.scoped)
  assert.equal(game.inventory.scopeLevel, 1)
  const { speed } = game.player
  const spread = game.spread
  advance(game, 24, { ...walk, aim: true })
  assert.ok(game.scoped)
  assert.equal(game.inventory.scopeLevel, 2)
  assert.ok(Math.abs(game.player.speed - speed) < 1e-6 && Math.abs(game.spread - spread) < 1e-6)
  game.step({ ...idle, aimPressed: true })
  assert.ok(!game.scoped)
  assert.equal(game.inventory.scopeLevel, 0)
})

test('an AWP shot cycles before returning to the same zoom and can fire accurately on the first unlocked tick', () => {
  const game = new Round([ground], [], start, 'attacker', () => .7)
  game.inventory.issue(awp)
  const precise = (shot: Shot | undefined) => {
    const { end } = shot!, range = Math.hypot(end.x, end.z)
    assert.ok(Math.hypot(end.x, end.y - game.player.eye.y) < .0025 * range)
  }
  for (const level of [1, 2]) {
    game.step({ ...idle, aimPressed: true })
    advance(game, 64)
    assert.ok(game.scoped)
    assert.equal(game.inventory.scopeLevel, level)

    const ammo = game.ammo
    precise(game.step(trigger))
    assert.ok(game.inventory.cycling && !game.scoped && !game.inventory.ready)
    const events = []
    for (let i = 1; i < awp.interval / tick; i++) {
      assert.equal(game.step({ ...trigger, firePressed: true }), undefined)
      assert.ok(!game.scoped && game.inventory.cycling && !game.inventory.reload)
      if (game.inventory.boltEvent) events.push(game.inventory.boltEvent)
    }
    assert.deepEqual(events, ['eject', 'lock'])
    advance(game, 16, trigger)
    assert.equal(game.ammo, ammo - 1)
    assert.ok(game.scoped && game.inventory.ready)
    assert.equal(game.inventory.scopeLevel, level)
  }

  assert.ok(game.step({ ...trigger, firePressed: true }))
  advance(game, Math.ceil(awp.interval / tick) - 1)
  precise(game.step(trigger))
})

test('a right click cancels either pending zoom; switching cannot skip cycling or restore zoom', () => {
  for (const action of ['cancel', 'cancelHigh', 'switch', 'hip']) {
    const game = new Round([ground], [], start)
    game.inventory.issue(awp)
    if (action !== 'hip') game.step({ ...idle, aim: true })
    advance(game, 16)
    if (action === 'cancelHigh' || action === 'switch') game.step({ ...idle, aimPressed: true })
    assert.ok(game.step(trigger))
    if (action === 'cancel' || action === 'cancelHigh') game.step({ ...idle, aim: true })
    if (action === 'switch') {
      game.step({ ...idle, action: 'secondary' })
      advance(game, 19)
      assert.equal(game.inventory.active?.spec, usp)
      game.step({ ...idle, action: 'primary' })
      advance(game, 48)
      assert.ok(!game.inventory.draw && game.inventory.cycling)
      assert.equal(game.step(trigger), undefined)
    }
    advance(game, 112)
    assert.ok(game.inventory.ready && !game.scoped && !game.aim)
    assert.equal(game.inventory.scopeLevel, 0)
    assert.equal(game.ammo, 4)
  }
})

test('the last chambered round starts a single automatic magazine reload only after cycling', () => {
  const game = new Round([ground], [], start)
  game.inventory.issue(awp)
  game.inventory.active!.ammo = 1
  game.step({ ...idle, aim: true })
  advance(game, 16)
  assert.ok(game.step(trigger))
  advance(game, Math.ceil(awp.interval / tick) - 1)
  assert.ok(game.inventory.cycling && !game.inventory.reload && !game.scoped)
  game.step(idle)
  assert.equal(game.inventory.reload, awp.reloadTime)
  advance(game, awp.reloadTime / tick)
  assert.ok(game.inventory.ready && !game.scoped)
  assert.equal(game.ammo, 5)
})

test('the USP fires once per press with its own cadence, recoil and armor penetration', () => {
  const steady = usp.handling.stand + usp.handling.spread
  const assignment = { map: new Navigation([ground], [ground]), posts: [start], first: 0 }
  const game = equippedRound([ground], [{ ...start, z: -10, team: 'defender', slot: 0, assignment }], start, 'attacker', () => 0)
  game.bots[0]!.blindUntil = Infinity
  game.step({ ...idle, action: 'secondary' })
  advance(game, Math.ceil(usp.drawTime / tick))
  const shot = game.step(trigger)
  assert.equal(shot?.weapon, 'USP')
  assert.deepEqual(shot?.wounds[0]?.impact, { zone: 'head', damage: 46, absorbed: 46, health: 54, armor: 8 })
  game.step(idle)
  assert.ok(game.pitch > 0 && game.spread > steady)
  assert.equal(game.step(trigger), undefined)
  advance(game, 2 / tick, trigger)
  assert.equal(game.ammo, 11)
  assert.equal(game.pitch, 0)
  assert.equal(game.spread, steady)

  // A release and a second press can both occur between two ticks.
  assert.ok(killed(game.step({ ...trigger, firePressed: true })))
  assert.equal(game.ammo, 10)
  assert.equal(game.inventory.slots.primary?.ammo, 30)
})

test('switching cancels a reload, but choosing the current or an empty slot does not', () => {
  const game = equippedRound([ground], [], start)
  const { inventory } = game
  advance(game, 64, trigger)
  game.step({ ...idle, reload: true })
  advance(game, 60)
  game.step({ ...idle, action: 'secondary' })
  assert.equal(inventory.reload, 0)
  advance(game, 128)
  assert.equal(inventory.slots.primary?.ammo, 19)
  assert.equal(game.spread, usp.handling.stand + usp.handling.spread)
  game.step({ ...idle, action: 'drop' })
  advance(game, 32)
  assert.equal(game.ammo, 19)
  assert.equal(game.spread, m4a4.handling.stand + m4a4.handling.spread)
  game.step({ ...idle, reload: true })
  game.step({ ...idle, action: 'primary' })
  game.step({ ...idle, action: 'secondary' })
  assert.equal(inventory.reload, m4a4.reloadTime - 2 * tick)
  advance(game, Math.ceil(m4a4.reloadTime / tick) - 3)
  assert.equal(game.ammo, 19)
  game.step(idle)
  assert.equal(game.ammo, 30)
})

test('walking over the rifle stows the same gun and magazine without interrupting a pistol reload', () => {
  const game = equippedRound([ground], [], start)
  const { inventory } = game
  const rifle = inventory.active!
  advance(game, 64, trigger)
  game.step({ ...idle, reload: true })
  assert.ok(game.pitch > 0)
  game.step({ ...idle, action: 'drop' })
  assert.equal(inventory.reload, 0)
  assert.equal(game.inventory.slots.primary, undefined)
  assert.equal(game.drops[0]?.gun, rifle)
  assert.equal(inventory.active?.spec, usp)
  advance(game, 128)
  game.player.position.z = game.drops[0]!.flight.position.z + 1
  assert.equal(game.pitch, 0)
  assert.equal(rifle.ammo, 19)
  assert.ok(game.step(trigger))
  game.step({ ...idle, reload: true })
  advance(game, 16, { ...idle, forward: 1 })
  assert.equal(inventory.slots.primary, rifle)
  assert.equal(inventory.active?.spec, usp)
  assert.equal(game.ammo, 11)
  assert.equal(inventory.reload, usp.reloadTime - 16 * tick)
  assert.equal(inventory.draw, 0)
  assert.equal(game.drops.length, 0)

  game.step({ ...idle, action: 'primary' })
  assert.equal(inventory.active, rifle)
  assert.equal(game.ammo, 19)
  assert.equal(inventory.draw, m4a4.drawTime)
})

test('an empty sidearm only starts a fresh automatic reload once drawn again', () => {
  const game = equippedRound([ground], [], start)
  const { inventory } = game
  game.step({ ...idle, action: 'secondary' })
  advance(game, 20)
  for (let round = 0; round < usp.capacity; round++) {
    assert.ok(game.step(trigger))
    advance(game, Math.ceil(usp.interval / tick) - 1)
  }
  assert.ok(inventory.reload > 0)
  game.step({ ...idle, action: 'drop' })
  advance(game, 128)
  game.player.position.z = game.drops[0]!.flight.position.z + 1
  advance(game, 18, { ...idle, forward: 1, aim: true })
  assert.equal(game.aim, 0)
  assert.equal(inventory.active?.spec, m4a4)
  assert.equal(inventory.slots.secondary?.ammo, 0)
  assert.equal(inventory.reload, 0)
  game.step({ ...idle, action: 'secondary' })
  assert.equal(game.ammo, 0)
  assert.equal(inventory.reload, 0)
  advance(game, Math.ceil(usp.drawTime / tick), trigger)
  assert.equal(inventory.reload, usp.reloadTime)
  advance(game, Math.ceil(usp.reloadTime / tick), trigger)
  assert.equal(game.ammo, 12)
  assert.equal(game.shots, 12)
})

test('drawing the knife cancels a reload, but switching away cannot skip a stab cooldown', () => {
  const game = equippedRound([ground], [], start)
  const { inventory } = game
  const gun = inventory.active!
  game.step(trigger)
  game.step({ ...idle, reload: true })
  assert.ok(inventory.reload)
  game.step({ ...idle, action: 'knife' })
  advance(game, 15, trigger)
  assert.ok(inventory.knife && !inventory.active && !inventory.swing)
  assert.equal(inventory.reload, 0)
  game.step({ ...idle, aimPressed: true })
  const began = game.time
  assert.equal(inventory.swing?.cut, 'stab')

  game.step({ ...idle, action: 'primary' })
  game.step({ ...idle, action: 'knife' })
  while (game.time + tick < began + .875) {
    game.step(trigger)
    assert.equal(game.strikes.length, 0)
    assert.equal(inventory.swing, undefined)
  }
  game.step({ ...idle, firePressed: true })
  assert.equal(inventory.swing?.cut, 'slash')
  assert.equal(inventory.firearm, gun)
  assert.equal(gun.ammo, gun.spec.capacity - 1)
  assert.equal(game.shots, 1)
})

test('the knife cannot be dropped and explicit selection survives pickups and stowing a grenade', () => {
  const game = new Round([ground], [], start)
  const { inventory } = game
  const gun = inventory.active
  game.step({ ...idle, action: 'drop' })
  assert.ok(inventory.knife)
  game.step({ ...idle, action: 'knife' })
  advance(game, 64)
  Object.assign(game.player.position, game.drops[0]!.flight.end)
  game.step({ ...idle, action: 'drop' })
  assert.ok(inventory.knife)
  assert.equal(game.gearEvents[0]?.type, 'take')
  assert.equal(game.drops.length, 0)
  assert.equal(inventory.firearm, gun)
  inventory.counts.flash = 1
  game.step({ ...idle, action: 'flash' })
  assert.ok(!inventory.knife && !inventory.active)
  game.step({ ...idle, action: 'last' })
  assert.ok(inventory.knife)
  game.step({ ...idle, action: 'secondary' })
  assert.equal(inventory.active, gun)
})

test('the quick switch goes back and forth between the last two items and skips what is gone', () => {
  const game = equippedRound([ground], [], start)
  const { inventory } = game
  const press = (action: NonNullable<Command['action']>) => {
    game.step({ ...idle, action })
    advance(game, 32)
    return inventory.held
  }
  assert.deepEqual([press('last'), press('last'), press('knife')], ['secondary', 'primary', 'knife'])
  assert.deepEqual([press('last'), press('last')], ['primary', 'knife'])
  assert.deepEqual([press('flash'), press('last'), press('last')], ['flash', 'knife', 'flash'])

  // Both flashes leave the hand. What was there before them comes next.
  for (let i = 0; i < 2; i++) {
    press('flash')
    advance(game, 2, trigger)
    advance(game, 64)
    assert.equal(inventory.held, 'primary')
  }
  assert.deepEqual([press('last'), press('last')], ['knife', 'primary'])
  assert.equal(press('drop'), 'secondary')
  assert.equal(press('last'), 'knife')
  assert.equal(game.shots, 0)
})

test('the knife boosts running by ten percent without speeding up walking or crouching', () => {
  const game = new Round([ground], [], start)
  const run = { ...idle, forward: 1, right: 1 }
  for (const [action, speed] of [['knife', runSpeed * 1.1], ['secondary', runSpeed]] as const) {
    game.step({ ...idle, action })
    advance(game, 32, run)
    assert.ok(Math.abs(game.player.speed - speed) < 1e-8)
    advance(game, 32, { ...run, walk: true })
    assert.ok(Math.abs(game.player.speed - 2.4) < 1e-8)
    advance(game, 32, { ...run, crouch: true })
    assert.ok(Math.abs(game.player.speed - 1.95) < 1e-8)
  }
})

test('the fallback knife yields to the nearest gun without drawing the second pickup', () => {
  const game = equippedRound(solids, [], starts.long)
  const { inventory } = game
  for (let index = 0; index < 3; index++) game.step({ ...idle, action: 'drop' })
  assert.equal(game.drops.length, 2)
  assert.equal(game.inventory.active, undefined)
  advance(game, 64, { ...trigger, aim: true, reload: true })
  assert.equal(game.shots, 0)
  assert.equal(game.aim, 0)
  assert.equal(inventory.reload, 0)
  assert.equal(game.drops.length, 2)
  // Beside the pistol, with the rifle half a metre further.
  const [rifle, pistol] = game.drops.map(drop => drop.flight.end!)
  Object.assign(game.player.position, { ...pistol, x: pistol!.x + .1 * Math.sign(pistol!.x - rifle!.x) })
  game.step(idle)
  assert.equal(inventory.active?.spec, usp)
  assert.equal(inventory.slots.primary?.spec, m4a4)
  assert.equal(inventory.slots.secondary?.spec, usp)
  assert.equal(inventory.draw, usp.drawTime)
  assert.equal(game.drops.length, 0)
  assert.deepEqual(game.gearEvents.map(event => event.type), ['take', 'take'])
  game.step(idle)
  assert.equal(game.gearEvents.length, 0)
  assert.equal(inventory.draw, usp.drawTime - tick)

  game.step({ ...idle, action: 'drop' })
  const fresh = new Round(solids, [], starts.long)
  assert.equal(fresh.drops.length, 0)
  assert.notEqual(fresh.inventory.slots.secondary, game.drops[0]!.gun)
  assert.ok(fresh.inventory.ready)
})

test('occupied slots and full grenade stacks skip closer drops without blocking eligible gear', () => {
  const game = equippedRound([ground], [], start)
  const { inventory } = game
  const rifle = inventory.active!
  const spare = new Firearm(m4a4)
  const farther = { ...lying({ ...start, x: .5 }), grenade: 'flash' } as const
  inventory.counts.flash = 1
  game.drops.push({ ...lying(start), gun: spare }, { ...lying(start), grenade: 'smoke' }, farther, { ...lying(start), grenade: 'flash' })
  advance(game, 4)
  assert.equal(inventory.active, rifle)
  assert.equal(inventory.slots.primary, rifle)
  assert.equal(inventory.counts.smoke, 1)
  assert.equal(inventory.counts.flash, 2)
  assert.equal(game.drops.length, 3)
  assert.equal(game.drops[0]!.gun, spare)
  assert.equal(game.drops[1]!.grenade, 'smoke')
  assert.equal(game.drops[2], farther)
})

test('thrown gear bounces off a wall, and nobody reaches it through one or from afar', () => {
  const wall = block('wall', -2, -.55, 2, -.4, 0, 3)
  const game = equippedRound([ground, wall], [], start)
  const { inventory, player } = game
  const { end } = toss([ground, wall], game.human)
  assert.ok(end && end.z > -.4 && !end.y)

  const drop = { ...lying({ ...start, z: -.3 }), gun: inventory.slots.primary! }
  delete inventory.slots.primary
  game.drops.push(drop)
  for (const depth of [3, -.9]) {
    player.position.z = depth
    game.step(idle)
    assert.equal(game.drops[0], drop)
  }
  player.position.z = 0
  game.step(idle)
  assert.equal(inventory.slots.primary, drop.gun)
  assert.equal(game.drops.length, 0)
})

test('guns thrown at the feet only come back after leaving and returning', () => {
  const game = equippedRound([ground], [], start)
  const { inventory, player } = game
  player.pitch = -Math.PI / 2
  game.step({ ...idle, action: 'drop' })
  game.step({ ...idle, action: 'drop' })
  const [first, second] = game.drops
  assert.ok(first && second && Math.abs(first.flight.end!.x - second.flight.end!.x) > .1)
  advance(game, 128)
  assert.equal(game.drops.length, 2)
  player.position.z = 2
  game.step(idle)
  player.position.z = 0
  game.step(idle)
  assert.deepEqual([inventory.slots.primary, inventory.slots.secondary], [first.gun, second.gun])
  assert.equal(game.drops.length, 0)
})

test('a throw straight up comes back to the hands', () => {
  const game = new Round([ground], [], start)
  const gun = game.inventory.active
  game.player.pitch = Math.PI / 2
  game.step({ ...idle, action: 'drop' })
  assert.ok(game.inventory.knife)
  advance(game, 32)
  assert.ok(game.drops[0]!.flight.position.y > 2.4)
  advance(game, 64)
  assert.equal(game.inventory.active, gun)
})

test('gear comes to rest on ramps and on both levels of a bridge, and is gone over the edge of the map', () => {
  const ramp = { ...ground, top: 2, dz: -.1 }
  const slope = new Round([ramp], [], start)
  const { end, normal } = toss([ramp], slope.human)
  assert.ok(end && Math.abs(end.y + end.z * .1) < 1e-8)
  assert.equal(normal.z, .1)

  for (const height of [0, bridge.top]) {
    const game = new Round(solids, [], { x: m(485), y: height, z: m(182), yaw: 0 })
    game.player.pitch = -1.2
    game.step({ ...idle, action: 'drop' })
    const drop = game.drops[0]!
    assert.ok(Math.abs(drop.flight.end!.y - height) < 1e-8)
    advance(game, 64)
    Object.assign(game.player.position, drop.flight.end, { y: height ? 0 : bridge.top })
    game.step(idle)
    assert.equal(game.drops[0], drop)
  }

  const ledge = new Round([{ ...ground, z0: -.3 }], [], start)
  ledge.step({ ...idle, action: 'drop' })
  assert.equal(ledge.drops[0]!.flight.end, undefined)
  advance(ledge, 128)
  assert.equal(ledge.drops.length, 0)
})
