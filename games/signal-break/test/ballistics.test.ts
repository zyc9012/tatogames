import assert from 'node:assert/strict'
import { test } from 'node:test'

import { Navigation } from '../src/ai/navigation.ts'
import { leaves, solids } from '../src/maps/emberhalt/layout.ts'
import { block, made, type Material, type Solid } from '../src/maps/geometry.ts'
import { fly } from '../src/simulation/ballistics.ts'
import { Fighter, type Team } from '../src/simulation/fighter.ts'
import { ak47, awp, usp, type WeaponSpec } from '../src/simulation/firearm.ts'
import { Player } from '../src/simulation/player.ts'
import { Round } from '../src/simulation/round.ts'

const idle = { forward: 0, right: 0, walk: false, jump: false, crouch: false, aim: false, reload: false, fire: false }
const floor = block('paving', -12, -24, 12, 12, -1, 0)
const start = { x: 0, y: 0, z: 0, yaw: 0 }
const ahead = { x: 0, y: 0, z: -1 }
const near = (value: number, goal: number) => assert.ok(Math.abs(value - goal) < .002, `${value} instead of ${goal}`)

// A wall two metres ahead, as thick as given.
function wall(material: Material, thickness: number, z = -2) {
  return made(material, block('wall', -3, z - thickness, 3, z, 0, 3))
}

function fighter(team: Team, z: number) {
  return new Fighter(team, new Player({ ...start, z }))
}

function shoot(world: readonly Solid[], spec: WeaponSpec, ...roster: Fighter[]) {
  const shooter = fighter('attacker', 0)
  return fly([floor, ...world], [shooter, ...roster], shooter, { x: 0, y: 1.3, z: 0 }, ahead, spec.bullet)
}

test('what is left of a bullet follows from gun, material and thickness as in CS2', () => {
  // Worked out by hand from its formula and its table of surfaces.
  for (const [spec, material, thickness, share] of [
    [ak47, 'wood', .18, .769], [ak47, 'wood', 1, .19], [ak47, 'brick', .24, .288], [ak47, 'concrete', .3, .205],
    [ak47, 'sheet', .1, .492], [ak47, 'glass', .12, .889], [awp, 'wood', 1.35, .486], [awp, 'brick', .36, .602],
    [awp, 'concrete', .6, .357], [usp, 'wood', .04, .732], [usp, 'brick', .24, 0], [ak47, 'concrete', .6, 0],
    [awp, 'barrel', .5, 0], [awp, 'tub', .5, 0], [awp, 'timber', 1.2, 0], [awp, 'wood', 2.4, 0],
  ] as const) {
    const enemy = fighter('defender', -8), { hits, marks } = shoot([wall(material, thickness)], spec, enemy)
    near(hits[0]?.share ?? 0, share)
    assert.equal(hits.length, share ? 1 : 0)
    assert.equal(marks.length >= 2, share > 0)
  }
})

test('a bullet leaves marks where it goes in and comes out, and the fifth wall always stops it', () => {
  const panes = [0, 1, 2, 3, 4].map(i => wall('glass', .1, -2 - i))
  const { marks, end, hits } = shoot(panes, awp, fighter('defender', -9))
  assert.deepEqual(marks.map(({ point, normal }) => [+point.z.toFixed(3), normal.z]),
    [[-2, 1], [-2.1, -1], [-3, 1], [-3.1, -1], [-4, 1], [-4.1, -1], [-5, 1], [-5.1, -1], [-6, 1]])
  near(end.z, -6)
  assert.equal(hits.length, 0)

  // Two solids that touch are one thick wall. The air between others is not counted.
  const pair = [wall('concrete', .3), wall('concrete', .3, -2.3)]
  assert.equal(shoot(pair, ak47).marks.length, 1)
  assert.equal(shoot([pair[0]!, wall('concrete', .1, -2.6)], awp).marks.length, 4)
  // On a slant the way through is longer.
  const shooter = fighter('attacker', 0), slant = { x: Math.SQRT1_2, y: 0, z: -Math.SQRT1_2 }
  const [into, out] = fly([wall('wood', .5)], [], shooter, { x: -3, y: 1, z: 0 }, slant, awp.bullet).marks
  near(out!.point.x - into!.point.x, .5)
})

test('a bullet goes on through opponents with less force, but a teammate stops it unharmed', () => {
  const front = fighter('defender', -3), back = fighter('defender', -5), mate = fighter('attacker', -4)
  const { hits } = shoot([], ak47, front, back)
  assert.deepEqual(hits.map(({ victim, through }) => [victim, through]), [[front, false], [back, true]])
  near(hits[1]!.share, .487)
  assert.deepEqual(shoot([], ak47, back, mate, front).hits.map(hit => hit.victim), [front])
  front.health = 0
  assert.deepEqual(shoot([], ak47, back, mate, front).hits, [])

  // Someone with the back to a wall does not open a way through it.
  const leaning = fighter('defender', -1.7)
  assert.deepEqual(shoot([wall('barrel', 1)], awp, leaning, back).hits.map(hit => hit.victim), [leaning])
})

test('a round counts one hit for two victims and tells the feed what was shot through', () => {
  const map = new Navigation([floor], [floor])
  const enemy = { ...start, team: 'defender' as const, slot: 0, assignment: { map, posts: [start], first: 0 } }
  const door = wall('wood', .18)
  for (const world of [[floor], [floor, door]]) {
    const game = new Round(world, [{ ...enemy, z: -4 }, { ...enemy, slot: 1, z: -6 }], start)
    for (const bot of game.bots) bot.blindUntil = Infinity
    game.inventory.issue(awp)
    game.step({ ...idle, aimPressed: true })
    // The scope takes a while to become steady.
    for (let i = 0; i < 64; i++) game.step(idle)
    const shot = game.step({ ...idle, fire: true })!
    assert.equal(shot.wounds.length, 2)
    assert.ok(shot.wounds[0]!.impact.damage >= shot.wounds[1]!.impact.damage)
    assert.deepEqual([game.hits, game.shots], [1, 1])
    assert.deepEqual(game.eliminations.map(({ through }) => through), world.includes(door) ? [true, true] : [false, true])
  }
})

test('the gates of Emberhalt are boards and the milk churns on its platform are full', () => {
  const { leaf, bottom } = leaves[0]!, { x, z, ux, uz, width } = leaf!
  const eye = { x: x + ux * width / 2 - uz, y: bottom + 1.2, z: z + uz * width / 2 + ux }
  const { marks, share } = fly(solids, [], fighter('attacker', 0), eye, { x: uz, y: 0, z: -ux }, ak47.bullet, 2)
  assert.deepEqual(marks.map(mark => mark.material), ['wood', 'wood'])
  near(share, .769)

  const churn = solids.find(s => s.made === 'barrel')!, middle = { x: (churn.x0 + churn.x1) / 2, z: (churn.z0 + churn.z1) / 2 }
  const hit = fly(solids, [], fighter('attacker', 0), { ...middle, y: churn.top + 1 }, { x: 0, y: -1, z: 0 }, awp.bullet)
  assert.deepEqual(hit.marks.map(mark => mark.material), ['metal'])
})
