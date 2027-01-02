import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Navigation } from '../src/ai/navigation.ts'
import { block } from '../src/maps/geometry.ts'
import { emberhaltNavigation, emberhaltRound } from '../src/maps/emberhalt/navigation.ts'
import type { Stuff } from '../src/simulation/drops.ts'
import { opposite, type Team } from '../src/simulation/fighter.ts'
import { ak47, awp, desertEagle, Firearm, m4a4, usp, type WeaponSpec } from '../src/simulation/firearm.ts'
import type { Flight } from '../src/simulation/flight.ts'
import { Match } from '../src/simulation/match.ts'
import { tick } from '../src/simulation/player.ts'
import { Round } from '../src/simulation/round.ts'
import { lying } from './loadout.ts'

const idle = { forward: 0, right: 0, crouch: false, walk: false, jump: false, aim: false, fire: false, reload: false }
const floor = block('paving', -12, -17, 12, 17, -1, 0)
const start = { x: 0, y: 0, z: 0, yaw: 0 }
const map = new Navigation([floor], [floor])

function facing(team: Team, z: number) {
  return { ...start, z, slot: team === 'attacker' ? 1 : 0, team, assignment: { map, posts: [{ ...start, z }], first: 0 } }
}

test('before the start a teammate catches a rifle out of the air and has it in hand', () => {
  const match = new Match('attacker', side => new Round([floor], [facing(side, -3.5), { ...facing(opposite(side), 14), x: 11 }], start, side))
  const { round } = match, { inventory } = round, [ally] = round.bots
  inventory.issue(ak47)
  const rifle = inventory.active!
  match.step({ ...idle, action: 'drop' })
  assert.ok(round.moving && !inventory.slots.primary && inventory.active?.spec === usp)
  const { flight } = round.drops[0]!
  for (let i = 0; i < 64 && round.drops.length; i++) match.step(idle)
  assert.ok(flight.flying && flight.position.y > .5)
  assert.deepEqual(round.gearEvents.map(({ type, fighter }) => [type, fighter]), [['take', ally]])
  assert.ok(ally!.inventory.active === rifle && ally!.inventory.ready)
  for (let i = 0; i < 32; i++) match.step(idle)
  assert.ok(!round.moving)
  assert.deepEqual([match.phase, round.time], ['ready', 0])

  match.deploy()
  match.step(idle)
  assert.equal(ally!.guard.gun, rifle)
})

test('everyone takes what they have room for, and teammates swap for a better gun from the player', () => {
  const gun = (spec: WeaponSpec) => ({ gun: new Firearm(spec) })
  const offer = (team: Team, owned: readonly WeaponSpec[], stuff: Stuff, fromPlayer = true) => {
    const round = new Round([floor], [facing(team, -3)], start), { inventory } = round.bots[0]!
    for (const spec of owned) inventory.issue(spec)
    const before = { ...inventory.slots }
    if (fromPlayer) {
      if (stuff.gun) round.inventory.receive({ gun: stuff.gun })
      else round.inventory.counts[stuff.grenade]++
      const item = stuff.gun ? stuff.gun.spec.slot : stuff.grenade
      round.prepare({ ...idle, action: item })
      round.prepare({ ...idle, action: 'drop' })
    } else round.drops.push({ ...lying({ ...start, z: -3 }), ...stuff })
    for (let i = 0; i < 64; i++) round.prepare(idle)
    const taken = stuff.gun ? inventory.slots[stuff.gun.spec.slot] === stuff.gun : inventory.counts[stuff.grenade] === 1
    return [taken, round.drops.find(drop => drop.gun && Object.values(before).includes(drop.gun))?.gun?.spec.name]
  }
  assert.deepEqual(offer('attacker', [], gun(m4a4)), [true, undefined])
  assert.deepEqual(offer('attacker', [ak47], gun(awp)), [true, 'AK-47'])
  assert.deepEqual(offer('attacker', [awp], gun(ak47)), [false, undefined])
  assert.deepEqual(offer('attacker', [ak47], gun(ak47)), [false, undefined])
  assert.deepEqual(offer('attacker', [], { grenade: 'he' }), [true, undefined])
  assert.deepEqual(offer('attacker', [ak47], gun(awp), false), [false, undefined])
  assert.deepEqual(offer('defender', [], gun(ak47)), [true, undefined])
  assert.deepEqual(offer('defender', [m4a4], gun(awp)), [false, undefined])
  assert.deepEqual(offer('defender', [], gun(desertEagle), false), [false, undefined])
})

test('a teammate walks over to a rifle that nobody caught, even if it lies right at a wall', () => {
  const round = emberhaltRound(emberhaltNavigation(), 'defender', 1)
  const { player, inventory } = round
  inventory.issue(m4a4)
  const rifle = inventory.active
  player.yaw += Math.PI
  let flight: Flight | undefined
  for (let i = 0; i < 6 / tick && (!flight || round.drops.length); i++) {
    round.step(i ? idle : { ...idle, action: 'drop' })
    flight ??= round.drops[0]?.flight
  }
  assert.ok(flight && !flight.flying)
  assert.ok(round.squads.defender.some(fighter => fighter !== round.human && fighter.inventory.active === rifle))
})

test('a bot picks up the rifle of the fallen, but keeps the pistol in hand until the fight is over', () => {
  const round = new Round([floor], [facing('defender', -8)], { ...start, yaw: Math.PI }), [bot] = round.bots
  const rifle = new Firearm(ak47)
  round.human.protect('helmet')
  Object.assign(bot!.walker.current, { yaw: 0 })
  for (let i = 0; i < 2 / tick && bot!.guard.state !== 'engage'; i++) round.step(idle)
  assert.equal(bot!.guard.state, 'engage')
  round.drops.push({ ...lying({ ...bot!.position }), gun: rifle })
  round.step(idle)
  assert.equal(bot!.inventory.slots.primary, rifle)
  for (let i = 0; i < 8; i++) round.step(idle)
  assert.equal(bot!.guard.gun.spec, usp)
  round.human.takeBlast(300)
  for (let i = 0; i < 1 / tick; i++) round.step(idle)
  assert.equal(bot!.guard.gun, rifle)
  assert.ok(bot!.inventory.ready)
})
