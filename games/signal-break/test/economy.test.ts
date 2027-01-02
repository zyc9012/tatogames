import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Navigation } from '../src/ai/navigation.ts'
import { block } from '../src/maps/geometry.ts'
import { starts } from '../src/maps/emberhalt/layout.ts'
import { emberhaltNavigation, emberhaltRound } from '../src/maps/emberhalt/navigation.ts'
import { opposite, type Fighter, type Team } from '../src/simulation/fighter.ts'
import { ak47, awp, desertEagle, m4a4, usp } from '../src/simulation/firearm.ts'
import { buyTime, Match } from '../src/simulation/match.ts'
import { tick } from '../src/simulation/player.ts'
import { Round } from '../src/simulation/round.ts'
import { killed } from './loadout.ts'

const map = emberhaltNavigation()
const idle = { forward: 0, right: 0, walk: false, jump: false, crouch: false, aim: false, reload: false, fire: false }

function play(team: Team) {
  return new Match(team, (side, n) => emberhaltRound(map, side, n))
}

function pistolOnly(fighter: Fighter) {
  const { inventory } = fighter
  assert.equal(inventory.active?.spec, usp)
  assert.equal(inventory.active.ammo, usp.capacity)
  assert.equal(inventory.slots.primary, undefined)
  assert.deepEqual(inventory.counts, { he: 0, flash: 0, smoke: 0 })
  assert.equal(fighter.armor, 0)
  assert.equal(fighter.helmet, false)
}

function timeout(match: Match) {
  match.deploy()
  match.remaining = tick
  match.step(idle)
  assert.equal(match.result?.reason, 'timeout')
  for (let i = 0; i < 4 / tick && match.phase === 'between'; i++) match.step(idle)
  assert.equal(match.phase, 'ready')
}

test('both teams open with the USP drawn, and neither a late purchase nor a second deploy changes play', () => {
  for (const side of ['attacker', 'defender'] as const) {
    const match = play(side)
    for (const fighter of [match.round.human, ...match.round.bots]) {
      pistolOnly(fighter)
      assert.equal(fighter.credits, 800)
    }
    match.deploy()
    for (const bot of match.round.bots) assert.equal(bot.guard.gun.spec, usp)
    match.step(idle)
    const remaining = match.remaining
    match.deploy()
    assert.equal(match.remaining, remaining)
    match.round.time = buyTime
    assert.equal(match.buy('Desert Eagle'), 'closed')
    assert.equal(match.round.human.credits, 800)
    pistolOnly(match.round.human)
  }
})

test('the shop serves for 20 seconds after the start, but only near the own spawn', () => {
  for (const side of ['attacker', 'defender'] as const) {
    const match = play(side), { round } = match, { human, squads } = round
    human.credits = 9000
    match.deploy()
    const home = { ...human.position }
    for (const at of [home, ...squads[side].map(f => ({ ...f.position }))]) {
      Object.assign(human.position, at)
      assert.ok(match.buying)
    }
    for (const at of [squads[opposite(side)][0]!.position, { ...home, y: home.y + 4 }, { ...home, z: home.z + 30 }]) {
      Object.assign(human.position, at)
      assert.equal(match.buy('vest'), 'closed')
    }
    Object.assign(human.position, home)
    round.time = buyTime - tick
    assert.equal(match.buy('vest'), 'bought')
    round.time = buyTime
    assert.equal(match.buy('helmet'), 'closed')
    round.time = 1
    human.health = 0
    assert.equal(match.buy('helmet'), 'closed')
  }
})

test('a gun bought during the round has to be drawn and never swallows a grenade that is leaving the hand', () => {
  const match = play('defender'), { human, inventory } = match.round
  human.credits = 9000
  match.deploy()
  match.step({ ...idle, fire: true })
  match.step({ ...idle, reload: true })
  assert.equal(match.buy('Desert Eagle'), 'bought')
  assert.equal(inventory.active?.spec, desertEagle)
  assert.equal(inventory.reload, 0)
  assert.equal(inventory.draw, desertEagle.drawTime)

  match.buy('he')
  match.step({ ...idle, action: 'he' })
  for (let i = 0; i < 32; i++) match.step({ ...idle, fire: true })
  match.step(idle)
  assert.ok(inventory.release)
  match.buy('M4A4')
  assert.equal(inventory.active?.spec, m4a4)
  assert.equal(inventory.counts.he, 1)
  for (let i = 0; i < 32; i++) match.step(idle)
  assert.ok(inventory.ready)
  assert.equal(match.round.grenades.length, 0)

  // A pistol goes into the holster of whoever holds something else.
  match.step({ ...idle, action: 'drop' })
  match.step({ ...idle, action: 'drop' })
  match.buy('M4A4')
  match.buy('Desert Eagle')
  assert.equal(inventory.active?.spec, m4a4)
  assert.equal(inventory.slots.secondary?.spec, desertEagle)
})

test('halftime moves every Emberhalt slot to the other side and reopens both pistol economies', () => {
  for (const opening of ['attacker', 'defender'] as const) {
    const match = play(opening)
    timeout(match)
    const previous = match.round
    for (const item of ['Desert Eagle', 'helmet', 'smoke'] as const) assert.equal(match.buy(item), 'bought')
    // Distinguish even the two slot-zero players without relying on bot array order.
    for (const [i, fighter] of [previous.human, ...previous.bots].entries()) fighter.stats.damage = (i + 1) * 10
    timeout(match)

    const { human, bots, device } = match.round
    assert.equal(human.team, opposite(opening))
    assert.deepEqual({ ...human.position, yaw: human.body.yaw }, human.team === 'attacker' ? starts.south : starts.north)
    const state = device!.state
    assert.ok(state.kind === 'carried')
    assert.equal(state.carrier, match.round.squads.attacker[0])
    assert.equal(state.carrier === human, human.team === 'attacker')
    assert.equal(match.score[match.squad('attacker')], 2)
    assert.equal(match.score[match.squad('defender')], 0)

    const rifle = human.team === 'attacker' ? 'AK-47' : 'M4A4'
    assert.equal(match.buy(rifle === 'AK-47' ? 'M4A4' : 'AK-47'), 'restricted')
    assert.equal(match.buy(rifle), 'insufficient')
    match.deploy()
    for (const fighter of [human, ...bots]) {
      const prior = previous.squads[opposite(fighter.team)].find(f => f.slot === fighter.slot)!
      assert.deepEqual(fighter.stats, prior.stats)
      assert.equal(fighter.credits, 800)
      assert.equal(fighter.income, 0)
      pistolOnly(fighter)
    }

    timeout(match)
    assert.equal(match.round.human.team, human.team)
    assert.equal(match.buy(rifle), 'bought')
    match.deploy()
    const ally = match.round.bots.find(bot => bot.team === human.team && bot.slot === 1)!
    assert.equal(ally.guard.gun.spec.name, rifle)
  }
})

test('the shop enforces team restrictions, available funds and full slots before debiting', () => {
  for (const team of ['attacker', 'defender'] as const) {
    const match = play(team)
    const { human, inventory } = match.round
    assert.equal(match.buy('AWP'), 'insufficient')
    assert.equal(match.buy('flash'), 'bought')
    assert.equal(match.buy('flash'), 'bought')
    assert.equal(match.buy('flash'), 'full')
    assert.equal(human.credits, 400)
    assert.equal(inventory.counts.flash, 2)
    human.credits = 10000
    assert.equal(match.buy(team === 'attacker' ? 'M4A4' : 'AK-47'), 'restricted')
    assert.equal(inventory.slots.primary, undefined)
    assert.equal(human.credits, 10000)
    for (const spec of [team === 'attacker' ? ak47 : m4a4, awp]) {
      assert.equal(match.buy(spec.name), 'bought')
      const balance = human.credits
      assert.equal(match.buy(spec.name), 'owned')
      assert.equal(human.credits, balance)
      assert.equal(inventory.active?.spec, spec)
    }
    assert.equal(match.buy('Desert Eagle'), 'bought')
    assert.equal(inventory.slots.secondary?.spec, desertEagle)
  }
})

test('a winning squad buys complementary utility after rifles and armor without borrowing money', () => {
  const match = play('defender')
  timeout(match)
  match.deploy()
  const guards = match.round.bots.filter(b => b.team === 'defender')
  const belt = guards.flatMap(b => Object.entries(b.inventory.counts).filter(([, count]) => count).map(([kind]) => kind))
  assert.deepEqual(belt.sort(), ['flash', 'he', 'smoke'])
  for (const bot of guards.filter(b => b.inventory.slots.primary)) {
    assert.equal(bot.inventory.active?.spec, m4a4)
    assert.equal(bot.armor, 100)
    assert.equal(bot.credits, bot.inventory.counts.flash ? 100 : 0)
  }
  const saving = guards.find(b => b.slot === 3)!
  assert.ok(saving.credits > 2000)
  assert.deepEqual(saving.inventory.counts, { he: 0, flash: 0, smoke: 0 })
})

test('survivors keep gear and worn armor, not recoil, empty magazines, drops or spent grenades', () => {
  const match = play('defender')
  const { human, inventory } = match.round
  human.credits = 6500
  for (const item of ['M4A4', 'Desert Eagle', 'vest', 'helmet', 'smoke', 'flash'] as const) {
    assert.equal(match.buy(item), 'bought')
  }
  assert.equal(human.credits, 1200)
  inventory.counts.flash--
  inventory.active!.ammo = 0
  match.round.human.recoil.fire(inventory.active!, match.round.player, 0, 0, () => 0)
  human.takeHit('body', usp)
  timeout(match)

  const next = match.round.human
  assert.equal(next.credits, 4450)
  assert.equal(next.health, 100)
  assert.ok(next.helmet && next.armor === 69)
  assert.equal(next.inventory.active?.spec, m4a4)
  assert.equal(next.inventory.active.ammo, m4a4.capacity)
  assert.equal(match.round.pitch, 0)
  assert.equal(next.inventory.slots.secondary?.spec, desertEagle)
  assert.deepEqual(next.inventory.counts, { he: 0, flash: 0, smoke: 1 })
  assert.equal(match.round.drops.length, 0)
  assert.equal(match.buy('vest'), 'bought')
  assert.ok(next.helmet && next.armor === 100)
})

test('a fallen player and bot lose kit but keep funds, and bots spend from their own accounts', () => {
  const match = play('attacker')
  const { human, bots } = match.round
  const ally = bots.find(b => b.team === human.team && b.slot === 1)!
  assert.equal(match.buy('Desert Eagle'), 'bought')
  ally.inventory.issue(ak47)
  ally.protect('helmet')
  human.takeBlast(300)
  ally.takeBlast(300)
  timeout(match)
  const next = match.round
  const teammate = next.bots.find(b => b.team === human.team && b.slot === ally.slot)!
  // The bot had 2900 to begin with, and bought before the player has to choose.
  pistolOnly(next.human)
  assert.equal(next.human.credits, 2200)
  assert.equal(match.phase, 'ready')
  assert.equal(teammate.guard.gun.spec, ak47)
  assert.equal(teammate.credits, 200)
})

test('a winner can collect the last opponent’s gun after the verdict and keep it into the next round', () => {
  const floor = block('paving', -6, -16, 6, 6, -1, 0)
  const start = { x: 0, y: 0, z: 0, yaw: 0 }
  const assignment = { map: new Navigation([floor], [floor]), posts: [start], first: 0 }
  const match = new Match('attacker', side => new Round([floor], [
    { ...start, z: -6, slot: 0, team: opposite(side), assignment },
  ], start, side))
  const { bots, human, inventory } = match.round
  const enemy = bots[0]!
  enemy.inventory.issue(m4a4)
  enemy.guard.gun.ammo = 9
  assert.equal(match.buy('M4A4'), 'restricted')
  assert.equal(match.buy('Desert Eagle'), 'bought')
  match.deploy()
  assert.ok(killed(match.step({ ...idle, fire: true })))
  assert.equal(match.phase, 'between')
  assert.equal(match.buy('vest'), 'closed')
  const { drops } = match.round
  assert.equal(drops[0]?.gun, enemy.guard.gun)
  for (let i = 0; i < 2 / tick && drops.length; i++) match.step({ ...idle, forward: 1 })
  assert.equal(inventory.slots.primary?.spec, m4a4)
  assert.equal(inventory.slots.primary.ammo, 9)
  assert.equal(inventory.active?.spec, desertEagle)

  while (match.phase === 'between') match.step(idle)
  assert.equal(human.income, 3550)
  assert.equal(match.round.human.credits, 3650)
  assert.equal(match.round.inventory.active?.spec, m4a4)
})

test('a bot can down the winning player after timeout without reversing the result or duplicating rewards', () => {
  const floor = block('paving', -10, -10, 10, 10, -1, 0)
  const start = { x: 0, y: 0, z: 0, yaw: 0 }
  const assignment = { map: new Navigation([floor], [floor]), posts: [start], first: 0 }
  const match = new Match('defender', side => new Round([floor], [
    { ...start, z: -5, slot: 0, team: opposite(side), assignment },
  ], start, side))
  const { human, bots } = match.round
  const opponent = bots[0]!
  opponent.inventory.issue(awp)
  assert.equal(match.buy('Desert Eagle'), 'bought')
  match.deploy()
  match.remaining = tick
  match.step(idle)
  assert.equal(match.result?.reason, 'timeout')
  assert.equal(human.health, 100)
  assert.equal(opponent.credits, 2900)

  for (let i = 0; i < 2 / tick; i++) match.step(idle)
  assert.equal(human.health, 0)
  const fatal = match.round.deathView?.elimination
  assert.ok(fatal && fatal.killer === opponent && fatal.victim === human)
  assert.equal(fatal.weapon, 'AWP')
  assert.equal(match.round.drops[0]?.gun, human.inventory.firearm)
  match.step({ ...idle, jump: true })
  assert.equal(match.round.spectating, undefined)
  assert.deepEqual(match.result, { winner: 'allies', side: 'defender', reason: 'timeout' })
  assert.equal(opponent.credits, 3200)
  while (match.phase === 'between') match.step(idle)
  assert.deepEqual(match.score, { allies: 1, enemies: 0 })
  assert.equal(match.round.deathView, undefined)
  pistolOnly(match.round.human)
  assert.equal(match.round.human.credits, 3350)
  // It keeps its rifle and spends 1500 on a helmet and two grenades.
  assert.equal(match.round.bots[0]!.credits, 1700)
  assert.equal(match.round.bots[0]!.income, 2400)
  assert.equal(match.round.bots[0]!.stats.kills, 1)
  assert.equal(match.round.human.stats.deaths, 1)
  assert.deepEqual(match.history, [{ winner: 'allies', side: 'defender', reason: 'timeout' }])
})

test('settlement caps the balance once and the next match starts with fresh accounts', () => {
  const match = play('attacker')
  match.round.human.credits = 9900
  timeout(match)
  assert.equal(match.round.human.income, 100)
  assert.equal(match.round.human.credits, 10000)
  assert.equal(play('attacker').round.human.credits, 800)
})
