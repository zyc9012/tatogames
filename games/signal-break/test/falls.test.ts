import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Navigation } from '../src/ai/navigation.ts'
import { block, ladder } from '../src/maps/geometry.ts'
import { usp } from '../src/simulation/firearm.ts'
import { Match } from '../src/simulation/match.ts'
import { fallDamage, Player, standingHeight, tick } from '../src/simulation/player.ts'
import { Round } from '../src/simulation/round.ts'

const idle = { forward: 0, right: 0, walk: false, jump: false, crouch: false, aim: false, reload: false, fire: false }
const floor = block('paving', -12, -24, 12, 12, -1, 0)
// A roof that ends two steps ahead.
const roof = (height: number) => block('building', -3, -1, 3, 6, 0, height)
const map = new Navigation([floor], [floor])
const enemy = { x: 9, y: 0, z: 9, team: 'defender' as const, slot: 0, assignment: { map, posts: [{ x: 9, y: 0, z: 9 }], first: 0 } }

// Walk off the edge, or jump at the last moment, and stop once down again.
function leap(height: number, jump = false) {
  const game = new Round([floor, roof(height)], [enemy], { x: 0, y: height, z: 0, yaw: 0 })
  for (const bot of game.bots) bot.blindUntil = Infinity
  game.human.protect('helmet')
  for (let i = 0; i < 20 / tick && (game.player.position.y > .01 || !game.player.grounded); i++) {
    game.step({ ...idle, forward: 1, jump: jump && game.player.position.z < -1 })
  }
  assert.equal(game.player.position.y, 0)
  return game
}

test('a fall costs as much health as one from the same height in CS2, and no armor', () => {
  for (const [height, damage] of [[0, 0], [5.3, 0], [6, 8], [8, 31], [10, 51], [15.6, 98], [15.8, 100]] as const) {
    assert.equal(fallDamage(height), damage)
  }
  for (const [height, jump, damage] of [[5, false, 0], [6, false, 8], [6, true, 19], [8, false, 31]] as const) {
    const game = leap(height, jump)
    assert.equal(game.human.health, 100 - damage, `${height} m`)
    assert.equal(game.human.armor, 100)
    assert.equal(game.bruise, damage)
    assert.equal(game.eliminations.length, 0)
    game.step(idle)
    assert.equal(game.bruise, 0)
  }
})

test('crouching in the air draws up the legs, so a jump gets onto what is a little too high', () => {
  const up = (height: number, crouch: boolean) => {
    const player = new Player({ x: 0, y: 0, z: -.5, yaw: 0 }), world = [floor, block('wall', -3, -20, 3, -2, 0, height)]
    for (let i = 0; i < 1.5 / tick; i++) player.move(world, { ...idle, forward: 1, jump: i === 8, crouch: crouch && i > 8 && i < 50 })
    assert.equal(player.height, standingHeight)
    return player.position.y
  }
  for (const [height, plain, crouched] of [[.85, .85, .85], [1, 0, 1], [1.15, 0, 1.15], [1.3, 0, 0]] as const) {
    assert.deepEqual([up(height, false), up(height, true)], [plain, crouched], `${height} m`)
  }

  // It changes neither how long the jump takes nor how far the body falls.
  const jumps = [false, true].map(crouch => {
    const player = new Player({ x: 0, y: 0, z: 0, yaw: 0 })
    let ticks = 0
    do player.move([floor], { ...idle, jump: !ticks, crouch: crouch && ticks > 0 && ticks < 30 })
    while (++ticks < 2 / tick && !player.grounded)
    return [ticks, player.fallen]
  })
  assert.equal(jumps[0]![0], jumps[1]![0])
  assert.ok(Math.abs(jumps[0]![1]! - jumps[1]![1]!) < .001)
})

test('only the part of a way down that is fallen counts, not what is climbed', () => {
  const height = 9
  for (const letGo of [-1, 4]) {
    const rungs = ladder(0, -1.1, { x: 0, z: -1 }, 0, height)
    const game = new Round([floor, roof(height), rungs], [], { x: 0, y: height, z: -.6, yaw: 0 })
    for (let i = 0; i < 12 / tick && (game.player.position.y > .01 || !game.player.grounded); i++) {
      const { climbing, position } = game.player
      game.player.pitch = climbing ? -1.2 : 0
      game.player.yaw = climbing ? Math.PI : 0
      game.step({ ...idle, forward: climbing ? 1 : .4, walk: !climbing, jump: !!climbing && position.y < letGo })
    }
    assert.equal(game.player.position.y, 0)
    assert.equal(game.human.health, 100)
  }
})

test('nobody is paid for a deadly fall, but whoever had hurt the victim assisted', () => {
  const match = new Match('attacker', () => new Round([floor, roof(17)], [enemy, { ...enemy, team: 'attacker', slot: 1, x: -9 }],
    { x: 0, y: 17, z: 0, yaw: 0 }), 1)
  const { human, bots: [rival, mate] } = match.round
  for (const bot of match.round.bots) bot.blindUntil = Infinity
  human.recordHit(rival!, human.takeHit('legs', usp))
  mate!.health = 0
  match.deploy()
  const { credits } = rival!
  for (let i = 0; i < 5 / tick && match.phase === 'live'; i++) match.step({ ...idle, forward: 1 })
  const [event] = match.round.eliminations
  assert.deepEqual([event?.killer, event?.victim, event?.weapon, event?.headshot], [undefined, human, 'fall', false])
  assert.equal(match.result?.reason, 'elimination')
  assert.deepEqual(human.stats, { kills: 0, deaths: 1, assists: 0, headshots: 0, damage: 0 })
  assert.deepEqual([rival!.stats.kills, rival!.stats.assists, rival!.credits - credits], [0, 1, 3250])
  assert.equal(match.round.kills, 0)
})
