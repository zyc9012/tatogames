import assert from 'node:assert/strict'
import { test } from 'node:test'

import { levels } from '../src/maps/index.ts'
import type { Team } from '../src/simulation/fighter.ts'
import { ak47, awp, m4a4 } from '../src/simulation/firearm.ts'
import { supply } from '../src/simulation/grenades.ts'
import { Match } from '../src/simulation/match.ts'
import { tick } from '../src/simulation/player.ts'
import { Tour } from '../src/simulation/tour.ts'

const idle = { forward: 0, right: 0, walk: false, crouch: false, jump: false, aim: false, fire: false, reload: false }
const sides: readonly Team[] = ['attacker', 'defender']

function visit(side: Team = 'defender', map: keyof typeof levels = 'emberhalt') {
  const level = levels[map]
  const tour = new Tour(level, level.navigation(), side)
  const step = (input: object = {}, count = 1) => { for (let i = 0; i < count; i++) tour.step({ ...idle, ...input }) }
  return { tour, step, round: tour.round, human: tour.round.human }
}

// Look at the chest of somebody.
function face({ tour }: ReturnType<typeof visit>, slot: number) {
  const { player, bots } = tour.round, { position: p } = bots[slot]!, { eye } = player
  player.yaw = Math.atan2(p.x - eye.x, eye.z - p.z)
  player.pitch = Math.atan2(p.y + 1.2 - eye.y, Math.hypot(p.x - eye.x, p.z - eye.z))
}

test('every spawn has targets in view that neither move nor fight back', () => {
  for (const map of Object.keys(levels) as (keyof typeof levels)[]) for (const side of sides) {
    const { round, step, human } = visit(side, map)
    assert.ok(round.bots.length >= 4, `${map} ${side}`)
    assert.ok(round.bots.every(bot => bot.team !== side))
    const before = round.bots.map(({ position }) => ({ ...position }))
    step({}, 128)
    assert.ok(round.bots.filter(bot => bot.onRadar).length >= 3, `${map} ${side}`)
    assert.deepEqual(round.bots.map(({ position }) => ({ ...position })), before)
    assert.ok(human.health === 100 && !round.gunfire.length)
  }
})

test('a visitor buys the guns of both sides for nothing, far from the spawn and long after the start', () => {
  const { tour, step, human } = visit()
  Object.assign(human.position, levels.emberhalt.sites.a)
  step({}, 64 * 30)
  for (const spec of [ak47, m4a4, awp]) {
    assert.ok(tour.buying && tour.buy(spec.name) === 'bought')
    assert.equal(human.inventory.slots.primary?.spec, spec)
  }
  assert.equal(human.credits, 800)
  assert.equal(tour.phase, 'live')
})

test('a thrown grenade is replaced and comes back to the hand', () => {
  const { step, round, human } = visit()
  step({ action: 'smoke' })
  step({}, 64)
  step({ fire: true }, 8)
  step({}, 16)
  assert.equal(round.grenades.length, 1)
  assert.equal(human.inventory.grenade, 'smoke')
  assert.deepEqual(human.inventory.counts, supply)
})

test('a visitor survives every fall, a player does not', () => {
  const level = levels.emberhalt, map = level.navigation()
  for (const match of [new Tour(level, map, 'attacker'), new Match('attacker', (team, n) => level.round(map, team, n))]) {
    match.deploy()
    match.round.player.position.y += 30
    for (let i = 0; i < 256; i++) match.step(idle)
    assert.equal(match.round.human.health, match instanceof Tour ? 100 : 0)
  }
})

test('hits are reported with what is left, and a target stands again after a while', () => {
  const visitor = visit(), { step, round, tour } = visitor
  tour.buy('AWP')
  step({}, 64)
  const slot = round.bots.findIndex((bot, i) => i % 2 === 0 && bot.onRadar)
  face(visitor, slot)
  step({ aim: true })
  step({ aim: true }, 30)
  step({ fire: true })
  const [blow] = round.blows, bot = round.bots[slot]!
  assert.ok(blow && blow.victim === bot && blow.impact.damage === 100 && !bot.health)
  step()
  assert.equal(round.blows.length, 0)
  assert.ok(!round.drops.length)
  step({}, Math.ceil(1.5 / tick))
  assert.equal(bot.health, 0)
  step({}, Math.ceil(.6 / tick))
  assert.equal(bot.health, 100)
})

test('one press puts one target in front of the wall the player looks at', () => {
  const { step, round } = visit()
  const { player, bots } = round
  player.yaw += Math.PI / 2
  const before = bots.map(({ position }) => ({ ...position }))
  step({ use: true }, 20)
  const moved = bots.filter(({ position }, i) => position.x !== before[i]!.x || position.z !== before[i]!.z)
  assert.equal(moved.length, 1)
  const { x, z } = moved[0]!.position, { eye } = player
  const away = Math.atan2(x - eye.x, eye.z - z) - player.yaw
  assert.ok(Math.abs(Math.atan2(Math.sin(away), Math.cos(away))) < .3)
})
