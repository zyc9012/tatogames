import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  Color, DataTexture, DepthTexture, Mesh, PerspectiveCamera, Raycaster, Texture, Vector3, type InstancedBufferGeometry, type ShaderMaterial,
} from 'three'

import { Navigation } from '../src/ai/navigation.ts'
import { block, doorLeaf, topAt, type Solid } from '../src/maps/geometry.ts'
import { Blast } from '../src/render/blast.ts'
import { Explosions } from '../src/render/explosion.ts'
import { smokeVolume } from '../src/render/smoke.ts'
import { trace } from '../src/simulation/collision.ts'
import { desertEagle, usp } from '../src/simulation/firearm.ts'
import { Grenade, smokeDuration, type GrenadeKind } from '../src/simulation/grenades.ts'
import { Match } from '../src/simulation/match.ts'
import { tick } from '../src/simulation/player.ts'
import { Round, type Command } from '../src/simulation/round.ts'
import { obscured, smokeClouds } from '../src/simulation/smoke.ts'
import { equippedRound, killed } from './loadout.ts'
import { twoSites } from './sites.ts'

const sunlight = { x: .82, y: 1, z: .44 }
const ground = block('paving', -60, -60, 60, 60, -1, 0)
const start = { x: 0, y: 0, z: 0, yaw: 0 }
const thrower = new Round([ground], [], start).human
const idle: Command = { forward: 0, right: 0, walk: false, jump: false, crouch: false, aim: false, fire: false, reload: false }

function advance(game: Round, seconds: number, input = idle) {
  for (let i = 0; i < Math.ceil(seconds / tick); i++) game.step(input)
}

function equip(game: Round, kind: GrenadeKind) {
  game.step({ ...idle, action: kind })
  advance(game, game.inventory.draw)
  assert.ok(game.inventory.ready && game.inventory.grenade === kind)
}

function release(game: Round) {
  game.step(idle)
  advance(game, game.inventory.release)
  const event = game.grenadeEvents[0]
  assert.equal(event?.type, 'throw')
  return event.grenade
}

function defense(kind: GrenadeKind, backup = false) {
  const floor = block('paving', -12, -8, 12, 30, -1, 0)
  const map = new Navigation([floor], [floor])
  const player = { ...start, z: 14 }
  const watch = { at: start, look: { ...player, y: 1.3 } }
  const posts = [watch, { at: { ...start, x: -9 }, look: { ...start, x: -11, y: 1.3 } }]
  const assignment = { map, posts: [player], first: 0 }
  const bots = posts.slice(0, backup ? 2 : 1).map(({ at }, slot) => ({ ...at, slot, team: 'defender' as const, assignment }))
  const game = new Round([floor], bots, player, 'attacker', Math.random, {
    ...twoSites(map, { ...player, z: 23 }, { ...start, x: -10 }), attack: 'a',
    defense: posts, approaches: [], relief: { a: watch, b: watch }, cover: { a: posts, b: posts },
  })
  game.time = 5
  game.bots[0]!.inventory.counts[kind] = 1
  return game
}

test('a bot HE launched before death keeps its owner, income and hit direction after the verdict', () => {
  const game = defense('he')
  const match = new Match('attacker', () => game)
  game.inventory.issue(desertEagle)
  match.deploy()
  const bot = game.bots[0]!
  for (let i = 0; i < 2 / tick && !game.grenades.length; i++) {
    match.step(idle)
    assert.equal(game.gunfire.length, 0)
  }
  const he = game.grenades[0]!
  assert.equal(he.thrower, bot)
  assert.equal(bot.inventory.counts.he, 0)
  assert.ok(bot.inventory.draw > 0 && bot.inventory.active?.spec === usp)
  assert.ok(killed(match.step({ ...idle, fire: true })))
  assert.equal(match.phase, 'between')
  const balance = bot.credits
  for (let i = 0; i < 2 / tick && game.human.health; i++) match.step(idle)
  assert.equal(game.deathView?.elimination?.killer, bot)
  assert.equal(game.deathView?.elimination?.weapon, 'he')
  assert.equal(game.wound?.source, he.position)
  assert.equal(game.grenadeEvents[0]?.impact, undefined)
  assert.equal(bot.credits, balance + 300)
  assert.equal(bot.stats.damage, 100)
  assert.equal(bot.stats.kills, 1)
  assert.deepEqual([game.shots, game.hits, game.kills], [1, 1, 1])
  assert.deepEqual(match.score, { allies: 1, enemies: 0 })
})

test('a bot killed mid-swing drops a recoverable unarmed canister, not a live projectile', () => {
  const game = defense('he')
  game.inventory.issue(desertEagle)
  const { inventory } = game.bots[0]!
  for (let i = 0; i < 2 / tick && !inventory.release; i++) game.step(idle)
  assert.ok(inventory.release && !inventory.active)
  assert.ok(killed(game.step({ ...idle, fire: true })))
  const drop = game.drops.find(d => d.grenade === 'he')!
  assert.equal(inventory.counts.he, 0)
  Object.assign(game.player.position, drop.flight.end)
  advance(game, 2)
  assert.equal(game.inventory.counts.he, 1)
  assert.equal(game.grenades.length, 0)
  assert.equal(game.human.health, 100)
})

test('the thrower rechecks the landing area when a teammate moves in during preparation', () => {
  const game = defense('he', true)
  const [bot, friend] = game.bots
  for (let i = 0; i < 2 / tick && !bot!.inventory.strength; i++) game.step(idle)
  assert.ok(bot!.inventory.strength)
  Object.assign(friend!.position, game.human.position, { x: 2 })
  advance(game, .6)
  assert.equal(bot!.inventory.grenade, undefined)
  assert.equal(bot!.inventory.counts.he, 1)
  assert.equal(game.grenades.length, 0)
})

test('a bot can flash a facing player and can screen an observed lane without shooting during the draw', () => {
  for (const kind of ['flash', 'smoke'] as const) {
    const game = defense(kind)
    const bot = game.bots[0]!
    for (let i = 0; i < 4 / tick && !game.grenades[0]?.burst; i++) {
      game.step(idle)
      if (bot.inventory.draw || bot.inventory.grenade) assert.equal(game.gunfire.length, 0)
    }
    const thrown = game.grenades[0]!
    assert.ok(thrown.burst && thrown.kind === kind && thrown.thrower === bot)
    if (kind === 'flash') {
      advance(game, .2)
      assert.ok(game.glare > .8)
      assert.ok(bot.blindUntil < game.time)
    } else {
      advance(game, .8)
      assert.equal(bot.guard.state, 'search')
      assert.equal(bot.onRadar, false)
      assert.ok(obscured([ground], smokeClouds(game.grenades, game.time), game.player.eye, bot.body.eye))
    }
  }
})

test('cycling skips spent items; holding, switching and cancelling never start a fuse', () => {
  const game = equippedRound([ground], [], start)
  const inv = game.inventory
  game.step({ ...idle, fire: true })
  game.step({ ...idle, reload: true })
  game.step({ ...idle, action: 'cycle' })
  assert.equal(inv.reload, 0)
  assert.equal(inv.grenade, 'he')
  for (const kind of ['flash', 'smoke', 'he']) {
    game.step({ ...idle, action: 'cycle' })
    assert.equal(inv.grenade, kind)
  }
  advance(game, 3, { ...idle, fire: true })
  assert.equal(game.grenades.length, 0)
  assert.equal(inv.strength, 'overhand')
  game.step({ ...idle, fire: true, action: 'primary' })
  advance(game, 1, { ...idle, fire: true })
  assert.equal(game.ammo, 29)
  assert.equal(inv.counts.he, 1)

  equip(game, 'he')
  game.step({ ...idle, aim: true })
  assert.equal(game.aim, 0)
  game.step({ ...idle, cancelThrow: true })
  advance(game, .4)
  assert.equal(game.grenades.length, 0)
  assert.equal(inv.strength, undefined)
  game.step({ ...idle, fire: true })
  release(game)
  assert.equal(inv.counts.he, 0)
  assert.equal(inv.active?.ammo, 29)
  game.step({ ...idle, action: 'he' })
  assert.equal(inv.grenade, undefined)
  game.step({ ...idle, action: 'cycle' })
  assert.equal(inv.grenade, 'flash')
  assert.equal(game.shots, 1)
})

test('primary, both and secondary throw different distances, with momentum inherited at release', () => {
  function distance(fire: boolean, aim: boolean, forward = 0) {
    const game = equippedRound([ground], [], start)
    equip(game, 'flash')
    advance(game, .25, { ...idle, fire, aim, forward })
    if (fire && aim) game.step({ ...idle, aim: true })
    const item = release(game)
    const origin = game.player.position.z
    advance(game, .35)
    assert.equal(game.inventory.counts.flash, 1)
    assert.equal(game.shots, 0)
    return origin - item.position.z
  }
  const full = distance(true, false)
  const middle = distance(true, true)
  const short = distance(false, true)
  assert.ok(short > 0 && short < middle && middle < full)
  assert.ok(distance(true, false, 1) > full)
})

test('switch-back, dropping, recovering and throwing keep the two flashes and gun slots independent', () => {
  const game = equippedRound([ground], [], start)
  const inv = game.inventory
  const activeSlot = () => inv.active?.spec.slot
  game.step({ ...idle, action: 'secondary' })
  equip(game, 'flash')
  game.step({ ...idle, fire: true })
  game.step({ ...idle, action: 'last' })
  assert.equal(activeSlot(), 'secondary')
  equip(game, 'flash')
  game.step({ ...idle, action: 'drop' })
  assert.equal(game.drops[0]?.grenade, 'flash')
  assert.equal(inv.counts.flash, 1)
  advance(game, 1.5, { ...idle, forward: 1 })
  assert.equal(inv.counts.flash, 2)
  assert.equal(game.drops.length, 0)
  assert.equal(activeSlot(), 'primary')
  equip(game, 'flash')
  game.step({ ...idle, fire: true })
  release(game)
  assert.equal(activeSlot(), 'primary')
  game.step({ ...idle, action: 'drop' })
  equip(game, 'flash')
  game.step({ ...idle, aim: true })
  release(game)
  assert.equal(inv.counts.flash, 0)
  assert.equal(activeSlot(), 'secondary')
  assert.equal(game.ammo, 12)
})

test('walking over a gun and a flash preserves a primed smoke and its release', () => {
  const game = equippedRound([ground], [], start)
  const inv = game.inventory
  game.step({ ...idle, action: 'drop' })
  equip(game, 'flash')
  game.step({ ...idle, action: 'drop' })
  equip(game, 'smoke')
  advance(game, 1.5, { ...idle, forward: 1, aim: true })
  assert.equal(game.drops.length, 0)
  assert.equal(inv.counts.flash, 2)
  assert.ok(inv.slots.primary)
  assert.equal(inv.grenade, 'smoke')
  assert.equal(inv.strength, 'underhand')
  assert.equal(release(game).kind, 'smoke')
})

test('an empty-handed pickup equips the grenade and leaves both gun slots empty', () => {
  const game = equippedRound([ground], [], start)
  const inv = game.inventory
  equip(game, 'he')
  game.step({ ...idle, action: 'drop' })
  game.player.yaw = Math.PI
  game.step({ ...idle, action: 'drop' })
  game.step({ ...idle, action: 'drop' })
  assert.ok(!inv.active && !inv.grenade)
  const { end } = game.drops.find(drop => drop.grenade)!.flight
  advance(game, 1)
  Object.assign(game.player.position, end)
  game.step(idle)
  assert.equal(inv.grenade, 'he')
  assert.equal(inv.counts.he, 1)
  assert.ok(inv.draw > 0)
  assert.deepEqual(inv.slots, {})
})

test('short sweeps still include the padded corner of a rotated door', () => {
  const gate = doorLeaf(0, 0, 1, 1, .1, 0, 1)
  const point = { x: -.1, y: 1.12, z: .035 }
  const fall = { x: 0, y: -6, z: 0 }
  const contact = trace([gate], point, fall, .05)
  assert.ok(contact && contact.distance < tick)
  assert.deepEqual(trace([gate], point, fall, .05, tick), contact)
  assert.equal(trace([gate], point, fall, .05, tick / 2), undefined)
})

test('a swept throw bounces off a thin oblique door and cannot spawn beyond a nearby wall', () => {
  const door = doorLeaf(-3, -3, 3, -1, .025, 0, 4)
  const wall = block('wall', -2, -.4, 2, -.33, 0, 3)
  for (const obstacle of [door, wall]) {
    const world = [ground, obstacle]
    const item = new Grenade({ kind: 'he', strength: 'overhand' }, thrower, world, 0)
    let bounces = 0
    for (let i = 1; i <= 32; i++) {
      if (item.step(world, i * tick) === 'bounce') bounces++
      assert.ok(item.position.z > (obstacle === wall ? -.33 : -2))
    }
    assert.equal(bounces, 1)
    if (obstacle === door) assert.ok(Math.abs(item.position.x) > 1)
  }
})

test('one blast respects cover, armor and allies without changing gun accuracy', () => {
  const wall = block('wall', 1, -10, 1.1, 0, 0, 3)
  const floor = block('paving', -10, -15, 10, 5, -1, 0)
  const world = [floor, wall]
  const assignment = { map: new Navigation(world, [floor]), posts: [start], first: 0 }
  const bot = { x: 0, y: 0, z: -6.5, assignment, slot: 0, team: 'defender', protection: 'none' } as const
  const game = new Round(world, [bot, { ...bot, x: 2 }, { ...bot, x: -.7, protection: 'vest' },
    { ...bot, x: -1.6, team: 'attacker' }], start)
  const item = new Grenade({ kind: 'he', strength: 'underhand' }, game.human, world, -1.5)
  Object.assign(item.position, { x: 0, y: .1, z: -6.5 })
  game.grenades.push(item)
  game.step(idle)
  assert.equal(item.burst, game.time)
  assert.equal(game.grenadeEvents[0]?.impact?.health, 0)
  assert.equal(game.eliminations[0]?.weapon, 'he')
  assert.equal(game.eliminations[0]?.headshot, false)
  assert.equal(game.bots[0]!.health, 0)
  assert.equal(game.bots[1]!.health, 100)
  assert.equal(game.bots[3]!.health, 100)
  const protectedHealth = game.bots[2]!.health
  assert.ok(protectedHealth > 0 && protectedHealth < 100)
  assert.equal(game.human.stats.damage, 200 - protectedHealth)
  advance(game, 1)
  assert.equal(game.bots[2]!.health, protectedHealth)
  assert.equal(game.kills, 1)
  assert.equal(game.shots, 0)
  assert.equal(game.hits, 0)
  advance(game, 1.5)
  assert.equal(game.bots[0]!.health, 0)
})

test('flash exposure depends on the view and cover at burst, not at selection', () => {
  function exposure(x: number, yaw: number) {
    const wall = block('wall', 1, -8, 1.1, 0, 0, 3)
    const game = equippedRound([ground, wall], [], start)
    equip(game, 'flash')
    game.step({ ...idle, aim: true })
    release(game)
    game.player.position.x = x
    game.player.yaw = yaw
    advance(game, 1.65)
    const value = game.glare
    advance(game, 3)
    assert.equal(game.glare, 0)
    return value
  }
  const facing = exposure(0, 0)
  assert.ok(facing > .8 && exposure(0, Math.PI) < facing / 2)
  assert.equal(exposure(2, 0), 0)
})

test('HE light respects solid cover and its scorch stays on the near side of a sloping ledge', () => {
  const ramp = block('paving', -.4, -3, 3, 3, -1, 0)
  ramp.dx = .2
  const world = [ramp, block('wall', .2, -2, .25, 2, 0, 2)]
  const he = new Grenade({ kind: 'he', strength: 'underhand' }, thrower, world, 0)
  Object.assign(he.position, { x: 0, y: .15, z: 0 })
  he.burst = 1
  const blast = new Blast(world)
  blast.update(1.06, [he], false)
  // The soot comes a frame after the light.
  blast.update(1.07, [he], false)
  const { light, scorch } = blast
  const ray = new Raycaster(light.position, new Vector3(1, 0, 0))
  ray.layers.mask = light.shadow.camera.layers.mask
  const hit = ray.intersectObject(blast)[0]
  assert.ok(hit && Math.abs(hit.distance - .2) < .0001)

  assert.ok(scorch.visible && scorch.material.map instanceof DataTexture)
  const { width, data } = scorch.material.map.image
  assert.ok(data instanceof Uint8Array)
  assert.ok(data[4 * (width / 2 * width + width / 2) + 3])
  const p = new Vector3()
  for (let i = 0; i < width * width; i++) {
    if (!data[4 * i + 3]) continue
    p.set((i % width + .5) / width - .5, (Math.floor(i / width) + .5) / width - .5, 0).applyMatrix4(scorch.matrix)
    assert.ok(p.x >= ramp.x0 && p.x < .2)
    assert.ok(Math.abs(p.y - topAt(ramp, p.x, p.z)) < .01)
  }

  blast.update(2, [], false)
  assert.ok(!light.intensity && scorch.visible)
  blast.reset()
  assert.ok(!scorch.visible)
  he.position.y = 3
  for (const time of [1.08, 1.09]) blast.update(time, [he], false)
  assert.ok(!scorch.visible)
})

test('a late HE can light the scene while the disruptor burst is fading', () => {
  const blast = new Blast([ground])
  const he = new Grenade({ kind: 'he', strength: 'underhand' }, thrower, [ground], 0)
  he.burst = 2
  he.position.x = 4
  blast.update(2.05, [{ kind: 'detonated', position: start, site: 'a', burst: 1.6 }, he], false)
  assert.ok(blast.light.intensity > 0)
  assert.equal(blast.light.position.x, he.position.x)
})

function exploding(world: Solid[], y: number, kind: GrenadeKind = 'he') {
  const explosions = new Explosions(new Texture(), world, sunlight, undefined, new Color(1, 1, 1))
  const camera = new PerspectiveCamera()
  camera.position.set(0, 1.6, 6)
  // The first frame only lets the driver prepare itself.
  explosions.update(0, [], camera, .001)
  const burst = (time: number) => {
    const item = new Grenade({ kind, strength: 'underhand' }, thrower, world, 0)
    Object.assign(item.position, { x: 0, y, z: 0 })
    item.burst = time
    return item
  }
  const update = (time: number, items: Grenade[]) => {
    explosions.update(time, items, camera, .001)
    return explosions.children.filter((o): o is Mesh<InstancedBufferGeometry, ShaderMaterial> => o instanceof Mesh && o.visible)
  }
  return { explosions, camera, burst, update }
}

test('gas stands on the ground below a blast, and goes all round one that is high up', () => {
  for (const [y, height, aloft] of [[.06, 0, 0], [.6, 0, 0], [2, 2, 1]] as const) {
    const { burst, update } = exploding([ground], y)
    const [gas] = update(1, [burst(1)])
    assert.ok(gas && Math.abs(gas.position.y - height) < .001)
    assert.equal(gas.material.uniforms.aloft!.value, aloft)
  }
})

test('no part of a blast passes a wall or a ceiling', () => {
  const world = [ground, block('wall', 1, -9, 1.1, 9, 0, 9), block('deck', -9, -9, 9, 9, 2.5, 2.7)]
  const { camera, burst, update } = exploding(world, .06)
  const item = burst(1)
  const [gas] = update(1, [item])
  assert.ok(gas)
  const { room, towards } = gas.material.uniforms
  assert.ok(Math.abs(room!.value.y - 1) < .001 && room!.value.x > 3 && Math.abs(room!.value.z - 2.5) < .001)
  assert.ok(towards!.value > 1)

  const way = gas.geometry.getAttribute('way'), trait = gas.geometry.getAttribute('trait')
  let stopped = 0
  for (let i = 0; i < way.count; i++) {
    const kind = trait.getX(i), slows = kind === 2 ? .9 : 7
    const x = way.getX(i) * (1 - Math.exp(-slows * trait.getZ(i))) / slows
    assert.ok(x < 1.001, `${kind} ${x}`)
    if (x > .999) stopped++
  }
  assert.ok(stopped > 5)

  // Seen from the other side it stays behind the wall, too.
  camera.position.set(6, 1.6, 0)
  update(1.01, [item])
  assert.ok(towards!.value < 1)
})

test('more blasts than there is room for take the places of the oldest', () => {
  const { explosions, burst, update } = exploding([ground], .06)
  const items = Array.from({ length: 7 }, (_, i) => burst(1 + .01 * i))
  assert.equal(update(1.1, items).length, explosions.children.length)
  // Each of them starts once only.
  const ages = update(1.2, items).map(({ material }) => material.uniforms.age!.value as number).sort()
  assert.ok(ages.every((age, i) => Math.abs(age - (.14 + .01 * i)) < 1e-6))
  assert.equal(update(3.5, []).length, 0)
})

test('a blast shakes whoever is near for a moment, a flash nobody', () => {
  const { explosions, burst, update } = exploding([ground], .06)
  update(1, [burst(1)])
  const at = (x: number, time: number) => explosions.tremor(time, { x, y: 1.6, z: 0 })
  assert.ok(at(1, 1) > at(5, 1) && at(5, 1) > at(5, 1.2) && at(5, 1.2) > 0)
  assert.ok(!at(12, 1) && !at(1, 1.7))

  const flash = exploding([ground], .06, 'flash')
  flash.update(1, [flash.burst(1)])
  assert.equal(flash.explosions.tremor(1, start), 0)
})

test('a roof outside the smoke volume shades the side away from any sun without reducing its coverage', () => {
  for (const side of [1, -1]) {
    const sun = { x: side * sunlight.x, y: sunlight.y, z: side * sunlight.z }
    const [near, far] = [side * 4, side * 12]
    const world = [ground, block('deck', Math.min(near, far), side > 0 ? -15 : -18, Math.max(near, far), side > 0 ? 6 : 3, 6, 6.5)]
    const smoke = new Grenade({ kind: 'smoke', strength: 'underhand' }, thrower, world, 0)
    Object.assign(smoke.position, { x: 0, y: .056, z: -6 })
    smoke.burst = 1
    const cloud = smokeVolume(new PerspectiveCamera(), new DepthTexture(1, 1), world, sun)
    assert.ok(cloud.update([smoke], 3, false))
    const { data, width } = cloud.uniforms.mask.value.image
    assert.ok(data)
    const c = width / 2
    const row = (c * width + c + 1) * width
    const cells = [2 * (row + c - 4), 2 * (row + c + 3)]
    const [open, shaded] = side > 0 ? cells : cells.reverse()
    assert.ok(data[open!] && data[open!] === data[shaded!])
    assert.ok(data[open! + 1] && !data[shaded! + 1])
    cloud.update([], 3, false)
    assert.equal(cloud.uniforms.shadowDensity.value, 0)
  }
})

test('smoke waits for rest, does not block a shot and expires on simulation time', () => {
  const floor = block('paving', -5, -18, 5, 4, -1, 0)
  const assignment = { map: new Navigation([floor], [floor]), posts: [start], first: 0 }
  const game = equippedRound([floor], [{ x: 0, y: 0, z: -14, team: 'defender', slot: 0, assignment }], start)
  game.bots[0]!.blindUntil = Infinity
  equip(game, 'smoke')
  game.step({ ...idle, aim: true })
  const item = release(game)
  advance(game, .7)
  assert.equal(item.burst, undefined)
  advance(game, 2)
  assert.ok(item.burst && item.position.y < .1)
  assert.ok(game.step({ ...idle, fire: true })?.wounds.length)
  advance(game, item.burst + smokeDuration - game.time - tick)
  assert.equal(game.grenades.length, 1)
  game.step(idle)
  assert.equal(game.grenades.length, 0)
})

test('smoke builds only the needed slices at ignition and catches up after a skipped frame', () => {
  const world = [ground, block('wall', -.08, -20, .08, 20, 0, 5)]
  const camera = new PerspectiveCamera()
  const cloud = smokeVolume(camera, new DepthTexture(1, 1), world, sunlight)
  const mask = cloud.uniforms.mask.value
  const smoke = new Grenade({ kind: 'smoke', strength: 'underhand' }, thrower, world, 0)
  Object.assign(smoke.position, { x: 1, y: .056, z: -6 })
  smoke.burst = 1
  const count = () => mask.image.data!.filter(v => v > 0).length

  cloud.update([smoke], 1.01, false)
  const initial = count()
  const version = mask.version
  cloud.update([smoke], 1.02, false)
  assert.equal(mask.version, version)
  cloud.update([smoke], 1.41, false)
  assert.ok(initial > 0 && initial < count())
  cloud.update([smoke], 2, false)
  const full = smokeVolume(camera, new DepthTexture(1, 1), world, sunlight)
  full.update([smoke], 2, false)
  assert.deepEqual(mask.image.data, full.uniforms.mask.value.image.data)
})

test('two clouds block independent lanes and retain their own masks as the nearer one expires', () => {
  const camera = new PerspectiveCamera(90, 2, .048, 295)
  const volume = smokeVolume(camera, new DepthTexture(1, 1), [ground], sunlight)
  const make = () => new Grenade({ kind: 'smoke', strength: 'mixed' }, thrower, [ground], 0)
  const flying = make(), near = make(), far = make()
  Object.assign(near.position, { x: -5, y: .055, z: -6 })
  Object.assign(far.position, { x: 5, y: .055, z: -10 })
  near.burst = 1
  far.burst = 2
  const items = [flying, near, far]
  const lane = (x: number) => obscured([ground], smokeClouds(items, 4), { x, y: 1.6, z: 0 }, { x, y: 1.6, z: -15 })
  assert.ok(lane(-5) && lane(5) && !lane(0))
  volume.update(items, 4, false)
  const { cloudCount, clouds, layers, mask } = volume.uniforms
  assert.equal(cloudCount.value, 2)
  assert.equal(clouds.value[0]!.x, 5)
  assert.notEqual(layers.value[0]!.w, layers.value[1]!.w)
  const slot = layers.value[0]!.w, version = mask.value.version
  items.splice(1, 1)
  assert.ok(lane(5) && !lane(-5))
  volume.update(items, 5, false)
  assert.equal(cloudCount.value, 1)
  assert.equal(layers.value[0]!.w, slot)
  assert.equal(mask.value.version, version)
})

test('smoke off camera skips compositing but its edge remains visible as it expands or the player turns', () => {
  const game = equippedRound([ground], [], start)
  equip(game, 'smoke')
  game.step({ ...idle, aim: true })
  const item = release(game)
  advance(game, 3)
  assert.ok(item.burst !== undefined)

  const camera = new PerspectiveCamera(60, 1, .048, 295)
  const cloud = smokeVolume(camera, new DepthTexture(1, 1), [ground], sunlight)
  const { x, y, z } = item.position
  function density(time: number) {
    assert.ok(cloud.update(game.grenades, time, false))
    return cloud.uniforms.density.value
  }

  // Ten metres ahead, the centre misses the right edge but a full cloud overlaps it.
  camera.position.set(x - 8, y + 1.2, z + 10)
  assert.equal(density(item.burst + .08), 0)
  assert.ok(density(game.time) > 0)
  camera.fov = 30
  camera.updateProjectionMatrix()
  assert.equal(density(game.time), 0)

  camera.position.x = x
  camera.rotation.y = Math.PI
  assert.equal(density(game.time), 0)
  camera.rotation.y = 0
  assert.ok(density(game.time) > 0)
  camera.position.z = z
  assert.ok(density(game.time) > 0)
  assert.equal(cloud.update([], 0, false), false)
  assert.equal(cloud.uniforms.density.value, 0)
})

test('smoke stays on the side of a thin wall where it landed, including after restarting', () => {
  const world = [ground, block('wall', -.05, -20, .05, 20, 0, 6)]
  const cloud = smokeVolume(new PerspectiveCamera(), new DepthTexture(1, 1), world, sunlight)
  for (const x of [-1, 1]) {
    const game = equippedRound(world, [], { ...start, x })
    equip(game, 'smoke')
    game.step({ ...idle, aim: true })
    release(game)
    advance(game, 3)
    assert.ok(cloud.update(game.grenades, game.time, false))
    const { width, data } = cloud.uniforms.mask.value.image
    assert.ok(data)
    const centre = Math.floor(width / 2)
    const sample = (dx: number) => data[2 * ((centre * width + centre + 1) * width + centre + dx)]
    assert.ok(sample(0))
    assert.equal(sample(-x * Math.round(width / 4)), 0)
    assert.equal(cloud.update([], 0, false), false)
  }
})
