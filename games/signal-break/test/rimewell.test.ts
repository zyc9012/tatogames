import assert from 'node:assert/strict'
import { test } from 'node:test'

import { holds } from '../src/maps/faces.ts'
import { footprint, inside, topAt } from '../src/maps/geometry.ts'
import { groundAt, lower, upper, type Face } from '../src/maps/rimewell/faces.ts'
import { conveyor, flats, ladders, lintels, rails, silo, spot } from '../src/maps/rimewell/layout.ts'
import { level } from '../src/maps/rimewell/level.ts'
import { playbook, post } from '../src/maps/rimewell/orders.ts'
import { bedrock, gallery, landing, pit, ring, roof, terrace, tunnel, yard } from '../src/maps/rimewell/plan.ts'
import { roomAt } from '../src/maps/rimewell/rooms.ts'
import { ceilingAt, trace } from '../src/simulation/collision.ts'
import { toss } from '../src/simulation/drops.ts'
import { Grenade } from '../src/simulation/grenades.ts'
import { Player, standingHeight, tick } from '../src/simulation/player.ts'
import { floorPlan, groundPattern } from '../src/ui/radar.ts'

const map = level.navigation()
const porch = flats.find(s => holds(s, spot(440, 488, 0).x, spot(440, 488, 0).z))!

test('one site of Rimewell lies below the other, and each place belongs to the one it leads to', () => {
  const { storeys, centres } = playbook
  assert.ok(Math.hypot(centres.a.x - centres.b.x, centres.a.z - centres.b.z) < 5 && centres.a.y - centres.b.y > 6)
  assert.ok(map.walkingDistance(centres.a, centres.b) > 20)
  for (const [at, site] of [
    [post(443, 399), 'a'], [post(500, 350, gallery), 'a'], [post(330, 400), 'a'], [post(438, 415, pit), 'b'], [post(438, 306, ring), 'b'],
    [post(530, 514, tunnel), 'b'], [post(438, 239, landing), 'b'], [post(438, 316, ring), 'b'],
  ] as const) assert.equal(storeys!.ward(at), site, JSON.stringify(at))
})

test('grenades go off and thrown guns stay in the pit of Rimewell, far below the ground', () => {
  const round = level.round(map, 'attacker', 1, 5)
  Object.assign(round.player.position, level.sites.b)
  const grenade = new Grenade({ kind: 'he', strength: 'underhand' }, round.human, level.solids, 0)
  let time = 0, event: ReturnType<typeof grenade.step>
  do event = grenade.step(level.solids, time += tick)
  while (!event || event === 'bounce')
  assert.equal(event, 'burst')
  assert.ok(grenade.position.y < pit + .2)
  assert.ok(Math.abs(toss(level.solids, round.human).end!.y - pit) < .01)
})

test('steps overhead alarm nobody in the mine, but those by the open well do', () => {
  const round = level.round(map, 'attacker', 1, 5)
  const bot = round.bots[0]!
  const hears = (ear: ReturnType<typeof post>, source: ReturnType<typeof post>) => {
    Object.assign(bot.position, ear)
    return round['near'](bot, [{ position: source, radius: 15, height: .1 }]).length > 0
  }
  assert.ok(!hears(post(438, 415, pit), post(438, 412)))
  assert.ok(!hears(post(438, 412), post(438, 415, pit)))
  assert.ok(hears(post(438, 415, pit), post(408, 390, ring)))
  assert.ok(hears(post(438, 268, ring), post(438, 239, landing)))
})

test('the ladders of Rimewell join its storeys, and one can shoot past every rail', () => {
  const ends = { gatehouse: [post(312, 430.5), post(322, 430.5, 6)], platform: [post(393.5, 403.3), post(387, 403.3, gallery)],
    gallery: [post(493.5, 358), post(486, 358, gallery)], shaft: [post(418, 463, -5), post(418, 456)] } as const
  for (const [name, [foot, head]] of Object.entries(ends)) {
    const { bottom, top } = ladders[name as keyof typeof ladders]
    assert.ok(Math.abs(foot.y - bottom) < .01 && Math.abs(head.y - top) < .01, name)
    for (const [from, to] of [[foot, head], [head, foot]] as const)
      assert.ok(map.walkingDistance(from, to) < 2.4 * (top - bottom) + 4, name)
  }

  for (const { x0, x1, z0, z1, bottom } of rails) {
    const [x, y, z] = [(x0 + x1) / 2, bottom + .5, (z0 + z1) / 2]
    const across = x1 - x0 < z1 - z0 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 }
    const wall = trace(level.solids, { x: x - .3 * across.x, y, z: z - .3 * across.z }, across)
    assert.ok(!wall || wall.distance > .35, `A rail stops shots at ${x.toFixed(1)}, ${z.toFixed(1)}`)
  }
})

test('nobody jumps out of Rimewell from a roof or a box, but shots pass over its fences', () => {
  for (const [x, z, y, dx, dz] of [
    [360, 345, roof, 0, -1], [345, 349, roof, -1, 0], [345, 455, roof, -.6, .8], [370, 487, silo.top, -.6, .8],
    [264, 440, yard + 2.65, 0, 1],
    [690, 345, terrace + 2.3, 0, -1],
  ] as const) {
    const player = new Player({ ...spot(x, z, y), yaw: Math.atan2(dx, -dz) }), p = player.position
    for (let i = 0; i < 4 / tick; i++) {
      player.move(level.solids, { forward: 1, right: 0, jump: i >= 12 && i % 14 === 0, walk: false, crouch: false })
      assert.ok(groundAt(p.x, p.z, p.y + .1) > bedrock, `Out at ${JSON.stringify(p)} from ${x}, ${z}`)
    }
  }
  assert.equal(trace(level.solids, spot(360, 345, roof + 1.6), { x: 0, y: 0, z: -1 }), undefined)
})

test('a leap from the silo of Rimewell ends on the roof of the porch, and no way out leads on from there', () => {
  const leap = new Player({ ...spot(390, 498, silo.top), yaw: Math.PI / 2 }), { position: p } = leap
  for (let i = 0; i < 2 / tick && p.y !== porch.top; i++)
    leap.move(level.solids, { forward: 1, right: 0, jump: p.x > spot(398, 0, 0).x, walk: false, crouch: false })
  assert.ok(leap.grounded && p.y === porch.top, `Ends at ${JSON.stringify(p)}`)

  for (let yaw = 0; yaw < 2 * Math.PI; yaw += Math.PI / 4) {
    const player = new Player({ ...p, yaw }), { position: end } = player
    for (let i = 0; i < 5 / tick; i++)
      player.move(level.solids, { forward: 1, right: 0, jump: i < 4 / tick && i % 14 === 0, walk: false, crouch: false })
    assert.ok(player.grounded && groundAt(end.x, end.z, end.y + .1) > bedrock, `Out at ${JSON.stringify(end)}`)
  }
})

test('the sloping gallery over the silo of Rimewell stops shots all along, and people where it hangs low', () => {
  const { from, to, wide, high } = conveyor
  for (const t of [.2, .5, .8]) {
    const [x, y, z] = (['x', 'y', 'z'] as const).map(k => from[k] + (to[k] - from[k]) * t) as [number, number, number]
    const hit = trace(level.solids, { x, y: y + high / 2, z: z + 4 }, { x: 0, y: 0, z: -1 })
    assert.ok(hit && Math.abs(hit.distance - 4 + wide / 2) < .3, `${t}: ${hit?.distance}`)
  }

  // Across the silo, straight at its side.
  const player = new Player({ x: 83, y: silo.top, z: 69, yaw: 0 })
  for (let i = 0; i < 2 / tick; i++) {
    player.move(level.solids, { forward: 1, right: 0, jump: false, walk: false, crouch: false })
    assert.ok(player.position.z > 66.5, `Walks through it to ${JSON.stringify(player.position)}`)
  }
})

test('every covered place in Rimewell has walls of its own, and every lintel rests on a wall at both ends', () => {
  const open = new Set(['worksYard', 'worksGate', 'north', 'south', 'pitheadRoof', 'silo'])
  for (const f of [...level.floors, ...level.basement!.floors]) {
    for (let x = f.x0 + .1; x < f.x1; x += .5) for (let z = f.z0 + .1; z < f.z1; z += .5) {
      const p = { x, y: topAt(f, x, z) + .01, z }, zone = level.zone(p)
      if (!inside(footprint(f).reverse(), p) || open.has(zone)) continue
      // The names of places begin a little outside their walls.
      if ([-.4, .4].some(d => level.zone({ ...p, x: x + d }) !== zone || level.zone({ ...p, z: z + d }) !== zone)) continue
      assert.ok(Number.isFinite(ceilingAt(level.solids, p)), `${level.zone(p)} is open to the sky at ${JSON.stringify(p)}`)
      assert.ok(roomAt(p.x, p.y, p.z), `Bare walls in ${level.zone(p)} at ${JSON.stringify(p)}`)
    }
  }

  for (const s of lintels) {
    const { x0, z0, x1, z1, bottom } = s, y = bottom + .1
    assert.ok(bottom - Math.max(yard, landing) >= standingHeight)
    for (const end of x1 - x0 > z1 - z0 ? [{ ...s, x1: x0 }, { ...s, x0: x1 }] : [{ ...s, z1: z0 }, { ...s, z0: z1 }]) {
      const rests = level.solids.some(o => o !== s && !o.diagonal && o.bottom < y && o.top > y &&
        o.x0 < end.x1 + .02 && o.x1 > end.x0 - .02 && o.z0 < end.z1 + .02 && o.z1 > end.z0 - .02)
      assert.ok(rests, `A lintel ends in the air: ${JSON.stringify(end)}`)
    }
  }
})

test('the drawn walls of Rimewell reach down to the ground, also where that slopes away', () => {
  const faces = [...upper, ...lower]
  // How far along a face a place lies, from 0 to 1, if it lies in its plane.
  const along = (f: Face, x: number, z: number) => {
    const [dx, dz] = [f.b[0] - f.a[0], f.b[1] - f.a[1]], [px, pz] = [x - f.a[0], z - f.a[1]]
    return Math.abs(px * f.normal[0] + pz * f.normal[1]) < .01 ? (px * dx + pz * dz) / (dx * dx + dz * dz) : -1
  }
  const at = ([l, r]: readonly [number, number], t: number) => l + (r - l) * t
  const within = (x: number, y: number, z: number) => level.solids.some(s => holds(s, x, z) && y > s.bottom && y < topAt(s, x, z))
  for (const f of faces) for (const t of [.1, .3, .5, .7, .9]) {
    const [x, z] = [at([f.a[0], f.b[0]], t), at([f.a[1], f.b[1]], t)], y = at(f.low, t) - .03
    const before = [x + f.normal[0] * .05, z + f.normal[1] * .05] as const, behind = [x - f.normal[0] * .05, z - f.normal[1] * .05] as const
    // Does the wall go on below this face, where somebody can see it?
    if (within(before[0], y, before[1]) || !within(behind[0], y, behind[1]) || groundAt(...before, y) === bedrock) continue
    const drawn = faces.some(g => {
      const u = g.normal[0] * f.normal[0] + g.normal[1] * f.normal[1] > .99 ? along(g, x, z) : -1
      return u >= 0 && u <= 1 && at(g.low, u) < y && at(g.high, u) > y
    })
    assert.ok(drawn, `Nothing covers the wall at ${x.toFixed(1)}, ${y.toFixed(2)}, ${z.toFixed(1)}`)
  }
})

test('the plan of Rimewell shows its storeys one below the other with a letter on each', () => {
  const plan = floorPlan(level)
  const [a, b] = [...plan.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="4"\/>/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }))
  assert.ok(a && b && a.y < level.extent.south && b.y > level.extent.south)
  const [width, height] = plan.match(/viewBox="0 0 (\d+) (\d+)"/)!.slice(1).map(Number) as [number, number]
  assert.ok(b.y < height && width === level.extent.east)

  // On its card in the menu, a map wider than it is deep shows a square round the sites.
  const [x, side] = groundPattern(level).match(/viewBox="(\d+) 0 (\d+) \2"/)!.slice(1).map(Number) as [number, number]
  assert.ok(Math.abs(x + side / 2 - level.sites.a.x) < 2 && x + side < level.extent.east)
})
