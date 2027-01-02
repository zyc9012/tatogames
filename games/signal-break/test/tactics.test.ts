import assert from 'node:assert/strict'
import { test } from 'node:test'

import type { Difficulty } from '../src/ai/difficulty.ts'
import { Navigation, separation } from '../src/ai/navigation.ts'
import { Support } from '../src/ai/support.ts'
import type { Post } from '../src/ai/tactics.ts'
import { block, type Point, type Solid } from '../src/maps/geometry.ts'
import { sites, starts } from '../src/maps/emberhalt/layout.ts'
import { emberhaltNavigation, emberhaltRound } from '../src/maps/emberhalt/navigation.ts'
import type { Deployment } from '../src/simulation/fighter.ts'
import { desertEagle, usp } from '../src/simulation/firearm.ts'
import { Grenade } from '../src/simulation/grenades.ts'
import { tick } from '../src/simulation/player.ts'
import { Round } from '../src/simulation/round.ts'
import { killed } from './loadout.ts'
import { twoSites } from './sites.ts'

const idle = { forward: 0, right: 0, walk: false, crouch: false, jump: false, aim: false, fire: false, reload: false }
const halt = emberhaltNavigation()
const floor = block('paving', -22, -22, 30, 22, -1, 0)
const point = (x: number, z: number) => ({ x, y: 0, z })
const watch = (at: Point, toward: Point) => ({ at, look: { ...toward, y: 1.3 } })

function advance(round: Round, seconds: number) {
  for (let i = 0; i < seconds / tick; i++) round.step(idle)
}

function sentries(enemies: Difficulty, range: number, walls: Solid[] = [], helpers: Post[] = []) {
  const world = [floor, ...walls]
  const map = new Navigation(world, [floor])
  const start = { ...point(0, range), yaw: 0 }
  const guard = watch(point(0, 0), start)
  const defense = [guard, ...helpers]
  const bots = defense.map(({ at }, slot) => ({
    ...at, slot, team: 'defender' as const, assignment: { map, posts: [start], first: 0, opening: at },
  }))
  return new Round(world, bots, start, 'attacker', Math.random, {
    ...twoSites(map, point(0, 12), point(-18, 15)), attack: 'a', approaches: [], defense,
    relief: { a: guard, b: guard }, cover: { a: defense, b: defense },
  }, { allies: 'normal', enemies })
}

test('higher levels react and track a moving player faster, but every level loses sight in smoke', () => {
  function track(level: Difficulty) {
    const round = sentries(level, 12)
    round.time = 10
    const bot = round.bots[0]!
    for (let i = 0; i < 2 / tick && !round.gunfire.length; i++) round.step({ ...idle, right: 1, walk: true })
    assert.ok(round.gunfire.length)
    const { x, z } = round.human.position
    const lag = Math.abs(bot.walker.current.yaw - Math.atan2(x, z))
    const fire = round.time - 10

    const smoke = new Grenade({ kind: 'smoke', strength: 'mixed' }, round.human, [floor], round.time - 2)
    Object.assign(smoke.position, { x: x / 2, y: .055, z: z / 2 })
    smoke.burst = round.time - 1
    round.grenades.push(smoke)
    const ammo = bot.guard.gun.ammo
    advance(round, .5)
    assert.equal(bot.guard.gun.ammo, ammo)
    assert.equal(bot.guard.sighting, undefined)
    return { lag, fire }
  }

  const easy = track('easy'), normal = track('normal'), hard = track('hard')
  assert.ok(easy.fire > normal.fire && normal.fire > hard.fire && hard.fire > 0)
  assert.ok(easy.lag > normal.lag && normal.lag > hard.lag && hard.lag > 0)
})

test('a nearby sound can lure an easy sentry away, but never reveals a silent change of position', () => {
  const wall = block('wall', -22, 2, 2, 2.2, 0, 4)
  for (const level of ['easy', 'normal', 'hard'] as const) {
    const round = sentries(level, 6, [wall])
    round.step({ ...idle, fire: true })
    round.player.position.x = -6
    advance(round, 1)
    const bot = round.bots[0]!
    assert.deepEqual(bot.walker.goal, point(0, level === 'easy' ? 6 : 0))
    assert.equal(bot.guard.gun.ammo, usp.capacity)
  }
})

test('hard squads find a second helper when the nearest teammate is cut off', () => {
  const walls = [block('wall', 1, -22, 1.15, 22, 0, 4), block('wall', -22, 1, -1.25, 2, 0, 4)]
  const helpers = [watch(point(2, 0), point(10, 0)), watch(point(-6, -1), point(-10, -1))]
  for (const level of ['normal', 'hard'] as const) {
    const round = sentries(level, 6, walls, helpers)
    advance(round, 1)
    const backup = round.bots[2]!
    assert.equal(backup.guard.subject, undefined)
    assert.equal(backup.position.x > -4, level === 'hard')
  }
})

test('a helper clearing its firing lane is not pulled back to a flank it already reached', () => {
  const world = [floor, block('wall', 1.2, 1, 22, 2, 0, 4)]
  const map = new Navigation(world, [floor])
  const bots = [point(0, 0), point(6, 0)].map((at, slot) => ({
    ...at, slot, team: 'defender' as const, assignment: { map, posts: [slot ? point(14, 0) : point(0, 6)], first: 0 },
  }))
  const round = new Round(world, bots, { ...point(0, 6), yaw: 0 })
  const helper = round.bots[1]!
  const support = new Support(round.squads.defender, twoSites(map, point(0, 10), point(-18, 15)), world)
  advance(round, .3)
  support.update(round.time, undefined)
  const flank = support.order(helper)?.investigate
  assert.ok(flank)
  Object.assign(helper.position, flank)
  assert.ok(support.order(helper)?.hold)
  helper.position.x += .8
  assert.equal(support.order(helper)?.investigate, undefined)
})

test('Emberhalt sends two groups by different routes and varies both sides independently of round parity', () => {
  const openings = new Set<string>(), defenses = new Set<string>()
  for (let n = 1; n <= 8; n++) {
    const round = emberhaltRound(halt, 'defender', n)
    advance(round, .5)
    assert.equal(round.attackCall, undefined)
    const goals = round.bots.filter(bot => bot.team === 'attacker').map(bot => bot.walker.goal)
    const groups = Array.from(new Set(goals), p => goals.filter(q => separation(p, q) < 1).length)
    assert.deepEqual(groups.sort(), [2, 3])
    openings.add(JSON.stringify(goals))
    defenses.add(JSON.stringify(round.bots.filter(bot => bot.team === 'defender').map(bot => bot.walker.goal)))
  }
  assert.equal(openings.size, 8)
  assert.ok(defenses.size > 2)
})

test('a human carrier can redirect the attack without announcing the new site or a drop to defenders', () => {
  const play = () => emberhaltRound(halt, 'attacker', 1)
  const round = play(), control = play()
  const other = round.attackCall!.site === 'a' ? 'b' : 'a'
  Object.assign(round.player.position, other === 'a' ? starts.long : starts.tunnels)
  round.step(idle)
  assert.equal(round.attackCall?.site, other)
  for (const bot of round.bots) {
    if (bot.team === 'attacker') assert.ok(separation(bot.walker.goal, sites[other]) < 16)
  }
  round.step({ ...idle, action: 'device' })
  round.step({ ...idle, action: 'drop' })
  assert.equal(round.attackCall, undefined)
  advance(round, 2)
  advance(control, 2 + 3 * tick)
  const defense = (r: Round) => r.squads.defender.map(f => f.position)
  assert.deepEqual(defense(round), defense(control))
})

test('a carrier under A stays committed even where the ramp first leads away from the site', () => {
  const round = emberhaltRound(halt, 'defender', 1)
  const carrier = round.squads.attacker[0]!
  for (const fighter of [round.human, ...round.bots]) if (fighter !== carrier) fighter.takeBlast(300)
  Object.assign(carrier.position, { x: sites.a.x, y: 0, z: sites.a.z + 7 })

  const device = round.device!
  for (let i = 0; i < 20 / tick && device.state.kind !== 'armed'; i++) round.step(idle)
  assert.equal(device.state.kind, 'armed')
  assert.equal(device.state.site, 'a')
  assert.equal(carrier.position.y, sites.a.y)
})

test('a lost sentry draws relief without revealing the shooter, and the spare can finish the long rotation', () => {
  const road = block('paving', -45, -6, 45, 23, -1, 0)
  const world = [road, block('wall', -44, 8, 44, 9, 0, 4)]
  const map = new Navigation(world, [road])
  const post = (x: number) => watch(point(x, 0), point(x, -6))
  const defense = [post(-36), { ...post(0), mobile: true }, post(28), post(40)]
  const bots = defense.map(({ at }, slot) => ({
    ...at, team: 'defender' as const, slot, assignment: { map, posts: [at], first: 0, opening: at },
  }))
  const relief = { a: post(-36), b: post(36) }
  const round = new Round(world, bots, { ...point(0, 18), yaw: 0 }, 'attacker', Math.random, {
    ...twoSites(map, relief.a.at, relief.b.at), attack: 'b', defense, approaches: [],
    relief, cover: { a: defense, b: defense },
  })
  const [sentry, mid, spare, anchor] = round.bots
  sentry!.takeBlast(300)
  sentry!.lastHit = round.time
  advance(round, 3)
  assert.deepEqual(mid!.walker.goal, relief.a.at)
  assert.deepEqual(spare!.walker.goal, defense[1]!.at)
  assert.deepEqual(anchor!.walker.goal, defense[3]!.at)

  mid!.takeBlast(300)
  mid!.lastHit = round.time
  advance(round, 14)
  assert.ok(separation(spare!.position, relief.a.at) < 1)
  assert.ok(separation(anchor!.position, defense[3]!.at) < 1)
  assert.equal(spare!.guard.subject, undefined)
  assert.equal(spare!.guard.gun.ammo, usp.capacity)
  advance(round, 4)
  assert.deepEqual(spare!.walker.goal, defense[2]!.at)
})

test('a point player waits for their partner but an idle carrier cannot stall the entry indefinitely', () => {
  const map = new Navigation([floor], [floor])
  const gate = watch(point(0, 0), point(0, 10))
  const post = watch(point(0, 14), gate.at)
  const assignment = { map, posts: [post.at], first: 0 }
  for (const catchUp of [true, false]) {
    const round = new Round([floor], [{ ...gate.at, slot: 1, team: 'attacker', assignment }],
      { ...point(0, -11), yaw: 0 }, 'attacker', Math.random, {
        ...twoSites(map, point(0, 16), point(-20, 15)), attack: 'a',
        approaches: [gate, gate], defense: [], relief: { a: post, b: post }, cover: { a: [post, post], b: [] },
      })
    advance(round, .5)
    const partner = round.bots[0]!
    assert.equal(partner.body.speed, 0)
    if (catchUp) round.player.position.z = -4
    advance(round, catchUp ? .75 : 3)
    assert.ok(partner.position.z > 1)
  }
})

test('two reports of one opponent do not force a rotation, and a late carrier stays on task', () => {
  const world = [floor, block('wall', -10, -6, 10, -5, 0, 4)]
  const map = new Navigation(world, [floor])
  const assignment = { map, posts: [point(0, 12)], first: 0 }
  const start = { ...point(-3, 9), yaw: 0 }
  const centres = { a: point(0, 9), b: point(22, -16) }
  const entry = [watch(point(0, -16), centres.a), watch(point(-3, 3), start), watch(point(3, 3), point(3, 9))]
  const defense = [watch(start, point(0, -4)), watch(point(3, 9), point(3, -9))]
  for (const [opponents, time, expected] of [[1, 0, 'a'], [2, 0, 'b'], [2, 78, 'a']] as const) {
    const bots: Deployment[] = entry.map(({ at }, slot) => ({ ...at, slot, team: 'attacker', assignment }))
    if (opponents === 2) bots.push({ ...defense[1]!.at, slot: 1, team: 'defender', assignment })
    const round = new Round(world, bots, start, 'defender', Math.random, {
      ...twoSites(map, centres.a, centres.b), attack: 'a', approaches: entry, defense,
      relief: { a: defense[0]!, b: defense[1]! }, cover: { a: entry, b: entry },
    })
    round.time = time
    advance(round, .375)
    const [carrier, left, right] = round.bots
    assert.equal(carrier!.guard.subject, undefined)
    assert.ok(left!.guard.sighting && right!.guard.sighting)
    assert.deepEqual(carrier!.walker.goal, centres[expected])
  }
})

test('a teammate can trade a fall around cover but cannot fire on a report or track a hidden player', () => {
  const world = [floor, block('wall', 1.2, 1, 22, 2, 0, 4)]
  const map = new Navigation(world, [floor])
  const assignment = { map, posts: [point(0, 12)], first: 0 }
  const start = { ...point(0, 6), yaw: 0 }
  const defense = [
    watch(point(0, 0), start), watch(point(5, -1), point(10, -1)),
    { ...watch(point(17, -8), point(19, -8)), mobile: true },
  ]
  const relief = { a: watch(point(17, -2), point(19, -2)), b: defense[2]! }
  const bots = defense.map(({ at }, slot) => ({ ...at, slot, team: 'defender' as const, assignment }))
  for (const hide of [false, true]) {
    const round = new Round(world, bots, start, 'attacker', Math.random, {
      ...twoSites(map, point(0, 8), point(-19, -14)), attack: 'a',
      approaches: [], defense, relief, cover: { a: defense, b: defense },
    })
    round.inventory.issue(desertEagle)
    advance(round, .375)
    const helper = round.bots[1]!, reserve = round.bots[2]!
    assert.equal(helper.guard.subject, undefined)
    assert.ok(helper.walker.goal.x < 0)
    assert.deepEqual(reserve.walker.goal, relief.a.at)
    assert.ok(killed(round.step({ ...idle, fire: true })))
    if (hide) Object.assign(round.player.position, point(12, 6))
    advance(round, .75)
    assert.equal(helper.guard.gun.ammo, usp.capacity)
    advance(round, 3)
    if (!hide) {
      assert.equal(round.deathView?.elimination?.killer, helper)
      continue
    }
    assert.equal(helper.guard.gun.ammo, usp.capacity)
    assert.equal(round.human.health, 100)
    assert.deepEqual(helper.walker.goal, defense[1]!.at)
    advance(round, 9)
    assert.deepEqual(reserve.walker.goal, defense[2]!.at)
  }
})
