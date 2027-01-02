import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Navigation } from '../src/ai/navigation.ts'
import { block } from '../src/maps/geometry.ts'
import { solids, starts } from '../src/maps/emberhalt/layout.ts'
import { emberhaltNavigation, emberhaltRound } from '../src/maps/emberhalt/navigation.ts'
import { m } from '../src/maps/emberhalt/plan.ts'
import { opposite, type Team } from '../src/simulation/fighter.ts'
import { ak47, m4a4, usp } from '../src/simulation/firearm.ts'
import { Match, roundTime, type SquadDifficulty } from '../src/simulation/match.ts'
import { tick } from '../src/simulation/player.ts'
import { Round } from '../src/simulation/round.ts'
import { resultNotice, words } from '../src/ui/locale.ts'
import { equippedRound, killed } from './loadout.ts'

const idle = { forward: 0, right: 0, walk: false, jump: false, crouch: false, aim: false, reload: false, fire: false }
const fire = { ...idle, fire: true }
const floor = block('paving', -12, -24, 12, 12, -1, 0)
const start = { x: 0, y: 0, z: 0, yaw: 0 }
const map = new Navigation([floor], [floor])
const assignment = { map, posts: [start], first: 0 }
const enemy = { x: 0, y: 0, z: -10, team: 'defender', slot: 0, assignment } as const
const ally = { ...enemy, team: 'attacker', slot: 1 } as const

function skirmish(side: Team) {
  return new Round([floor], [{ ...enemy, team: opposite(side) }, { ...ally, team: side, x: 4 }], start, side)
}

test('shots select the protected torso or exposed legs, including the lower hit spheres', () => {
  for (const height of [1.23, .88, .55, .21]) {
    const game = equippedRound([floor], [enemy], start)
    game.player.look(0, Math.atan2(height - game.player.eye.y, -enemy.z))
    const shot = game.step(fire)
    const impact = shot?.wounds[0]?.impact
    assert.ok(impact?.health)
    assert.equal(impact.zone, height > .55 ? 'body' : 'legs')
    assert.equal(impact.armor, height > .55 ? 65 : 100)
  }
})

test('a teammate blocks a shot without damage or hit credit; fallen fighters no longer block', () => {
  const game = equippedRound([floor], [enemy, { ...ally, z: -5 }], start)
  assert.deepEqual(game.step(fire)?.wounds, [])
  assert.deepEqual(game.bots.map(b => b.health), [100, 100])
  assert.equal(game.hits, 0)
  assert.equal(game.human.stats.damage, 0)
  game.bots[1]!.takeBlast(300)
  for (let i = 0; i < 32; i++) game.step(idle)
  const [hit] = game.step(fire)!.wounds
  assert.equal(hit?.victim, game.bots[0])
  assert.deepEqual(hit?.impact, { zone: 'head', damage: 73, absorbed: 25, health: 27, armor: 2 })
  assert.equal(game.hits, 1)
  assert.equal(game.human.stats.damage, 73)
})

test('held slashes hit only the nearest opponent once per contact, without recording shots', () => {
  const game = new Round([floor], [{ ...enemy, z: -1.5 }, { ...enemy, slot: 1, z: -.95 }], start)
  for (const bot of game.bots) bot.blindUntil = 5
  game.step({ ...idle, action: 'knife' })
  const hits = []
  for (let i = 0; i < 88; i++) {
    assert.equal(game.step(fire), undefined)
    for (const strike of game.strikes) hits.push([game.time, strike.impact?.damage])
  }
  assert.deepEqual(hits, [[25 * tick, 40], [53 * tick, 40], [81 * tick, 20]])
  assert.deepEqual(game.bots.map(bot => bot.health), [100, 0])
  assert.equal(game.drops[0]?.gun, game.bots[1]!.guard.gun)
  assert.equal(game.human.stats.damage, 100)
  assert.equal(game.kills, 1)
  assert.equal(game.shots, 0)
  assert.equal(game.hits, 0)
})

test('knife contact checks the arc, range, cover and teammates at impact rather than on press', () => {
  const wall = block('wall', -2, -.62, 2, -.55, 0, 3)
  function strike(x: number, z: number, stab = false, obstacle?: 'wall' | 'ally') {
    const bots = [{ ...enemy, z: -1.3 }]
    const game = new Round(obstacle === 'wall' ? [floor, wall] : [floor],
      obstacle === 'ally' ? [...bots, { ...ally, z: -.7 }] : bots, start)
    for (const bot of game.bots) bot.blindUntil = 5
    game.step({ ...idle, action: 'knife' })
    for (let i = 0; i < 16; i++) game.step(idle)
    game.step({ ...idle, aimPressed: stab, firePressed: !stab })
    Object.assign(game.bots[0]!.position, { x, z })
    for (let i = 0; i < 15 && !game.strikes.length; i++) game.step(idle)
    assert.equal(game.strikes.length, 1)
    if (obstacle) assert.ok(game.bots.every(bot => bot.health === 100))
    return game.strikes[0]!
  }
  assert.equal(strike(0, -1.3, true).impact?.damage, 65)
  assert.equal(strike(.5, -1.3).impact?.damage, 40)
  assert.equal(strike(.5, -1.3, true).impact, undefined)
  assert.equal(strike(0, -2).impact, undefined)
  assert.equal(strike(0, -1.3, false, 'wall').surface, 'stone')
  assert.equal(strike(0, -1.3, false, 'ally').impact, undefined)
})

test('a lethal armored backstab earns the knife bonus alongside a gun kill, even after the verdict', () => {
  const away = { ...assignment, posts: [{ ...start, z: -9 }] }
  for (const timeout of [false, true]) {
    const match = new Match('attacker', side => new Round([floor], [
      { ...enemy, z: -.85 }, { ...enemy, slot: 1, z: -1.34, assignment: away, protection: 'helmet' },
      { ...ally, x: 4 },
    ], start, side))
    const { human, bots } = match.round
    const victim = bots[1]!, helper = bots[2]!
    victim.blindUntil = 5
    victim.recordHit(helper, victim.takeHit('legs', usp))
    match.buy('Desert Eagle')
    match.deploy()
    if (timeout) match.remaining = tick
    assert.ok(killed(match.step(fire)))
    match.step({ ...idle, action: 'knife' })
    for (let i = 0; i < 48; i++) match.step({ ...idle, aim: true })
    assert.deepEqual(match.round.eliminations.map(e => e.weapon), ['Desert Eagle', 'knife'])
    assert.equal(match.result?.reason, timeout ? 'timeout' : 'elimination')
    assert.equal(human.income, (timeout ? 2100 : 3250) + 300 + 1500)
    assert.equal(human.stats.headshots, 1)
    assert.equal(helper.stats.assists, 1)
    assert.equal(victim.armor, 0)
    assert.equal(match.accuracy, '100%')
  }
})

test('post-verdict kills and assists follow the squad across halves, but damage contributors reset', () => {
  const match = new Match('attacker', skirmish, 2)
  match.deploy()
  const { human, bots } = match.round
  const target = bots[0]!, helper = bots[1]!
  for (let i = 0; i < 2; i++) target.recordHit(helper, target.takeHit('legs', m4a4))
  target.recordHit(human, target.takeHit('body', m4a4))
  match.remaining = tick
  match.step(idle)
  assert.equal(match.result?.reason, 'timeout')
  assert.ok(killed(match.step(fire)))
  assert.equal(human.income, 2400)
  assert.equal(match.round.eliminations[0]?.headshot, true)
  assert.deepEqual(human.stats, { kills: 1, deaths: 0, assists: 0, headshots: 1, damage: 50 })
  assert.deepEqual(helper.stats, { kills: 0, deaths: 0, assists: 1, headshots: 0, damage: 50 })
  assert.equal(target.stats.deaths, 1)
  while (match.phase === 'between') match.step(idle)
  assert.equal(match.round.human.team, 'defender')
  assert.deepEqual(match.score, { allies: 0, enemies: 1 })
  assert.equal(match.round.human.credits, 800)
  assert.equal(match.round.drops.length, 0)
  assert.equal(match.round.human.stats.kills, 1)
  assert.equal(match.round.bots[0]!.stats.deaths, 1)

  match.deploy()
  match.round.human.inventory.issue(ak47)
  match.round.bots[0]!.protect('none')
  assert.ok(killed(match.step(fire)))
  assert.equal(match.round.bots[1]!.stats.assists, 1)
  assert.equal(match.round.human.stats.damage, 150)
  assert.equal(match.kills, 2)
})

test('cargo stops a shot before a fighter on the far side', () => {
  const map = emberhaltNavigation()
  const bot = { ...enemy, x: m(520), z: m(355), assignment: { map, posts: [starts.long], first: 0 } }
  const game = equippedRound(solids, [bot], { x: m(656), y: 0, z: bot.z, yaw: -Math.PI / 2 })
  const shot = game.step(fire)
  assert.deepEqual(shot?.wounds, [])
  assert.equal(shot?.marks[0]?.point.x, m(587))
  assert.equal(game.bots[0]!.health, 100)
  assert.equal(game.bots[0]!.armor, 100)
})

test('a burst carries cadence across ticks; reload interrupts fire and replenishes the magazine once', () => {
  const game = equippedRound([floor], [], start)
  for (let i = 0; i < 1 / tick; i++) game.step(fire)
  assert.equal(game.ammo, 19)
  assert.ok(game.spread > 0)
  game.step({ ...idle, reload: true })
  for (let i = 0; i < 1 / tick; i++) game.step(fire)
  assert.equal(game.shots, 11)
  for (let i = 0; i < (m4a4.reloadTime - 1) / tick; i++) game.step(idle)
  assert.equal(game.ammo, 30)
  assert.ok(game.spread < .006)
})

test('teammates engage the opposing squad, not the human, and finish fights without player credit', () => {
  const allyPost = { ...assignment, posts: [{ x: 0, y: 0, z: -20 }] }
  const game = new Round([floor], [
    { ...ally, z: -4, assignment: allyPost }, { ...enemy, z: -13, protection: 'none', assignment: allyPost },
  ], start)
  const friend = game.bots[0]!, rival = game.bots[1]!
  rival.blindUntil = 20
  let assisted = false
  for (let i = 0; i < 20 / tick && rival.health; i++) {
    game.step(idle)
    assert.notEqual(friend.guard.subject, game.human)
    if (game.gunfire.some(r => r.shooter === friend && r.shot.wounds[0]?.victim === rival)) assisted = true
  }
  assert.ok(assisted && !rival.health)
  assert.equal(game.eliminations[0]?.weapon, friend.guard.gun.spec.name)
  assert.deepEqual([game.shots, game.hits, game.kills], [0, 0, 0])
})

test('the death view lasts three simulated seconds, then follows a surviving teammate', () => {
  const game = emberhaltRound(emberhaltNavigation(), 'defender', 1)
  game.human.takeBlast(300)
  game.step(fire)
  const start = game.time
  const ally = game.bots.find(bot => bot.team === 'defender')!
  const origin = { ...ally.position }
  for (let i = 1; i < 3 / tick; i++) game.step(fire)
  assert.equal(game.deathView?.time, start)
  assert.equal(game.viewer, game.human)
  assert.notDeepEqual(ally.position, origin)
  ally.takeBlast(300)
  game.step(fire)
  assert.equal(game.time, start + 3)
  assert.equal(game.deathView, undefined)
  const first = game.spectating!
  assert.equal(first.team, 'defender')
  assert.notEqual(first, ally)
  game.step({ ...fire, jump: true })
  assert.notEqual(game.spectating, first)
  game.spectating!.takeBlast(300)
  game.step(fire)
  assert.ok(game.spectating?.health && game.spectating.team === 'defender')
  assert.equal(game.human.health, 0)
  assert.equal(game.shots, 0)
  assert.equal(game.living('defender'), 2)
})

test('a spectator sees the spread and the recoil of the gun that they watch', () => {
  const post = (z: number) => ({ ...assignment, posts: [{ x: 0, y: 0, z }] })
  const game = new Round([floor], [
    { ...ally, z: -4, assignment: post(-4) }, { ...enemy, z: -16, protection: 'helmet', assignment: post(-16) },
  ], start)
  const friend = game.bots[0]!
  for (const bot of game.bots) bot.blindUntil = 3.5
  game.human.takeBlast(300)
  while (game.time < 3.4) game.step(idle)
  assert.equal(game.viewer, friend)
  assert.ok(!friend.busy)

  const { stand, spread, fire: shot } = friend.guard.gun.spec.handling
  assert.ok(Math.abs(game.spread - stand - spread) < .0001)
  let widest = 0, highest = 0
  for (let i = 0; i < 3 / tick && friend.health; i++) {
    game.step(idle)
    widest = Math.max(widest, game.spread)
    highest = Math.max(highest, game.pitch - friend.pitch)
  }
  assert.ok(widest > stand + shot && highest > .002)
  assert.equal(game.shots, 0)
})

test('preparation freezes play but all three seconds after a last-tick win remain playable', () => {
  const match = new Match('attacker', side => equippedRound([floor], [
    { ...enemy, team: opposite(side), protection: 'none' },
  ], start, side))
  for (let round = 1; round <= 3; round++) {
    assert.equal(match.number, round)
    assert.equal(match.phase, 'ready')
    const game = match.round
    while (match.phase === 'ready') match.step(fire)
    assert.equal(match.remaining, roundTime)
    assert.equal(game.shots, 0)
    assert.equal(game.ammo, 30)
    assert.equal(game.bots[0]!.health, 100)
    // This test requires a one-shot opponent even after the bot buys armor.
    game.inventory.issue(ak47)
    game.bots[0]!.protect('none')
    match.remaining = tick
    assert.ok(killed(match.step(fire)))
    assert.equal(match.result?.winner, 'allies')
    const atWin = game.time
    for (let i = 0; i < 3 / tick; i++) {
      assert.equal(match.phase, 'between')
      const shot = match.step({ ...idle, forward: 1, jump: !i, fire: i === 48 })
      if (!i) assert.ok(!game.player.grounded)
      if (i === 48) assert.ok(shot && !shot.wounds.length)
    }
    assert.equal(game.time, atWin + 3)
    assert.equal(game.eliminations[0]?.weapon, 'AK-47')
    assert.ok(game.player.position.z < -10)
    assert.equal(match.score.allies, round)
    assert.equal(match.history.length, round)
    assert.equal(game.shots, 2)
  }
  assert.equal(match.phase, 'over')
  match.step(fire)
  assert.equal(match.kills, 3)
  assert.equal(match.accuracy, '50%')
  assert.equal(match.winner, 'allies')
  assert.deepEqual(match.score, { allies: 3, enemies: 0 })
  assert.deepEqual(match.history, [
    { winner: 'allies', side: 'attacker', reason: 'elimination' },
    { winner: 'allies', side: 'attacker', reason: 'elimination' },
    { winner: 'allies', side: 'defender', reason: 'timeout' },
  ])
})

test('the result notice follows the player’s squad across halftime and announces the match point immediately', () => {
  for (const opening of ['attacker', 'defender'] as const) {
    const match = new Match(opening, skirmish, 2)
    for (let i = 1; i <= 3; i++) {
      assert.equal(resultNotice(match, words.zh), undefined)
      match.deploy()
      match.remaining = tick
      match.step(idle)
      const won = match.round.human.team === 'defender'
      for (const t of Object.values(words)) {
        const notice = resultNotice(match, t)!
        assert.ok(notice.detail.includes(t.defenseWin) && notice.detail.includes(t.timeout))
        if (i < 3) {
          assert.equal(notice.title, won ? t.roundWon : t.roundLost)
          assert.equal(notice.next, `${i === 1 ? t.switchIn : t.nextIn} 3`)
        } else {
          assert.equal(notice.title, won ? t.victory : t.defeat)
          assert.equal(notice.next, '')
        }
      }
      while (match.phase === 'between') match.step(idle)
    }
    assert.equal(resultNotice(match, words.zh)?.title, opening === 'attacker' ? words.zh.victory : words.zh.defeat)
  }
})

test('losing by elimination does not credit the player with wiping the other squad', () => {
  const match = new Match('attacker', skirmish, 1)
  match.deploy()
  for (const fighter of match.round.squads.attacker) fighter.takeBlast(300)
  match.step(idle)
  const notice = resultNotice(match, words.zh)!
  assert.equal(notice.title, words.zh.defeat)
  assert.ok(notice.detail.includes(words.zh.teamOut) && !notice.detail.includes(words.zh.elimination))
})

test('each opening side switches once in a full-length match, except in a single round', () => {
  const create = (side: Team) => new Round([floor], [{ ...enemy, team: opposite(side) }], start, side)
  for (const opening of ['attacker', 'defender'] as const) {
    for (const [target, firstHalf, last] of [[1, 1, 1], [2, 1, 3], [3, 2, 5], [13, 12, 25]] as const) {
      const match = new Match(opening, create, target)
      for (let i = 1; i <= last; i++) {
        assert.equal(match.phase, 'ready')
        assert.equal(match.number, i)
        const side = i <= firstHalf ? opening : opposite(opening)
        assert.equal(match.round.human.team, side)
        match.deploy()
        const loser = i % 2 ? match.round.human : match.round.bots[0]!
        loser.takeBlast(300)
        match.step(idle)
        assert.equal(match.result?.side, opposite(loser.team))
        assert.equal(match.winner, i === last ? 'enemies' : undefined)
        for (let j = 1; j < 3 / tick; j++) match.step(idle)
        assert.equal(match.phase, 'between')
        assert.equal(match.round.human.team, side)
        match.step(idle)
      }
      assert.equal(match.phase, 'over')
      assert.equal(match.number, last)
      assert.deepEqual(match.score, { allies: target - 1, enemies: target })
    }
  }

  for (const invalid of [0, 1.5, 14]) assert.throws(() => new Match('attacker', create, invalid), RangeError)
})

test('difficulty follows the original squad at halftime and a changed selection waits for a new match', () => {
  const halt = emberhaltNavigation()
  const levels: SquadDifficulty = { allies: 'hard', enemies: 'easy' }
  const start = () => new Match('defender', (team, n, difficulty) => emberhaltRound(halt, team, n, 0, difficulty), 2, levels)
  const match = start()
  levels.allies = 'easy'
  levels.enemies = 'normal'
  for (const side of ['defender', 'attacker'] as const) {
    assert.equal(match.round.human.team, side)
    for (const bot of match.round.bots) assert.equal(bot.difficulty, bot.team === side ? 'hard' : 'easy')
    if (side === 'defender') {
      match.deploy()
      match.remaining = tick
      for (let i = 0; i <= 3 / tick; i++) match.step(idle)
    }
  }
  const next = start()
  for (const bot of next.round.bots) assert.equal(bot.difficulty, bot.team === 'defender' ? 'easy' : 'normal')
})

test('defense wins a timeout, but losing the player alone does not end a round', () => {
  const match = new Match('attacker', skirmish)
  while (match.phase === 'ready') match.step(idle)
  match.round.human.takeBlast(300)
  match.step(idle)
  assert.equal(match.phase, 'live')
  assert.ok(match.round.deathView)
  match.step({ ...idle, jump: true })
  assert.ok(match.round.spectating)
  assert.equal(match.round.deathView, undefined)
  match.remaining = tick
  match.step(idle)
  assert.equal(match.result?.side, 'defender')
  assert.equal(match.score.enemies, 1)
})
