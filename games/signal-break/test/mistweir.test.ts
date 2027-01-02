import assert from 'node:assert/strict'
import { test } from 'node:test'

import { separation } from '../src/ai/navigation.ts'
import { Walker } from '../src/ai/walker.ts'
import { footprint, inside, topAt } from '../src/maps/geometry.ts'
import { faces } from '../src/maps/mistweir/faces.ts'
import { lintels } from '../src/maps/mistweir/layout.ts'
import { level } from '../src/maps/mistweir/level.ts'
import { post } from '../src/maps/mistweir/orders.ts'
import { bank, channel, dock, dormitory, drain, hall, mx, mz, yard } from '../src/maps/mistweir/plan.ts'
import { roomAt } from '../src/maps/mistweir/rooms/table.ts'
import { ceilingAt, trace } from '../src/simulation/collision.ts'
import { Player, tick } from '../src/simulation/player.ts'

const map = level.navigation()

test('the courts, rooms and passages of Mistweir keep the widths of the plan', () => {
  // West and east or north and south edges in plan units, measured above the parapets.
  for (const [x, z, low, high, axis, y] of [
    [356, 200, 345, 367, 'x', drain], [470, 296, 276, 376, 'z', yard], [429, 400, 396, 449, 'x', .5], [143, 240, 63, 252, 'x', yard],
    [280, 170, 94, 191.8, 'z', yard], [190, 50, 31, 72, 'z', dormitory], [671, 680, 607, 706, 'z', hall], [809, 340, 790, 856, 'x', 1.5],
    [703, 480, 683, 724, 'x', channel], [235, 430, 209, 288, 'x', .6], [220, 600, 145, 268, 'x', channel],
    [700, 105, 90, 121, 'z', channel],
    [600, 40, 24, 52, 'z', dock], [430, 92, 77, 139, 'z', bank], [842, 400, 790, 856, 'x', dock], [329, 500, 462, 515, 'z', yard],
  ] as const) {
    const eye = { x: mx(x), y: y + 1.95, z: mz(z) }
    for (const [sign, edge] of [[-1, low], [1, high]] as const) {
      const wall = trace(level.solids, eye, axis === 'x' ? { x: sign, y: 0, z: 0 } : { x: 0, y: 0, z: sign })
      const expected = Math.abs((axis === 'x' ? mx(edge) : mz(edge)) - eye[axis])
      assert.ok(wall && Math.abs(wall.distance - expected) < .32, `${x}, ${z}: ${wall?.distance} instead of ${expected}`)
    }
  }
})

test('the drops at Mistweir lead one way', () => {
  for (const [from, to] of [
    [post(326, 270, bank), post(326, 330)], [post(150, 60, dormitory), post(150, 95)],
  ] as const) {
    assert.ok(map.walkingDistance(from, to) < 12)
    assert.ok(map.walkingDistance(to, from) > 40)
  }
})

test('cases and a ladder lead from A up to the platform, and bots come down over the cases', () => {
  // Nothing but running east, and jumping where something is in the way.
  for (const from of [post(520, 595, dock), post(540, 635.4, dock)]) {
    const player = new Player({ ...from, yaw: Math.PI / 2 }), { position: p } = player
    for (let i = 0; i < 4 / tick && (p.y < hall || !player.grounded); i++)
      player.move(level.solids, { forward: 1, right: 0, walk: false, crouch: false, jump: i > 9 && player.grounded && player.speed < 2 })
    assert.ok(player.grounded && p.y === hall, `Ends at ${JSON.stringify(p)}`)
  }

  const below = post(545, 620, dock), above = post(570, 620, hall)
  assert.ok(map.route(below, above)!.some(p => p.ladder) && map.route(above, below)!.some(p => p.drop))
  assert.ok(map.walkingDistance(below, above) < 16 && map.walkingDistance(above, below) < 16)
  const walker = new Walker(above, { map, posts: [below], first: 0 })
  for (let i = 0; i < 6 / tick && separation(walker.body.position, below) > .6; i++) walker.step(level.solids, [])
  assert.ok(separation(walker.body.position, below) <= .6, `Stuck at ${JSON.stringify(walker.body.position)}`)
})

test('every room of Mistweir has a ceiling and colours of its own, and every lintel rests on a wall at both ends', () => {
  const rooms = new Set(['dormitory', 'kitchen', 'foyer', 'television', 'canteen', 'stairwell', 'gallery', 'relays', 'hallStairs',
    'turbines'])
  for (const f of level.floors) {
    for (let x = f.x0 + .1; x < f.x1; x += .4) for (let z = f.z0 + .1; z < f.z1; z += .4) {
      const p = { x, y: topAt(f, x, z) + .01, z }
      if (!rooms.has(level.zone(p))) continue
      assert.ok(Number.isFinite(ceilingAt(level.solids, p)), `${level.zone(p)} at ${JSON.stringify(p)}`)
      assert.ok(roomAt(p.x, p.y, p.z), `Bare walls in ${level.zone(p)} at ${JSON.stringify(p)}`)
    }
  }

  for (const s of lintels) {
    const { x0, z0, x1, z1 } = s
    const y = s.bottom + .1
    for (const end of x1 - x0 > z1 - z0 ? [{ ...s, x1: x0 }, { ...s, x0: x1 }] : [{ ...s, z1: z0 }, { ...s, z0: z1 }]) {
      const rests = level.solids.some(o => o !== s && !o.diagonal && o.bottom < y && o.top > y &&
        o.x0 < end.x1 + .02 && o.x1 > end.x0 - .02 && o.z0 < end.z1 + .02 && o.z1 > end.z0 - .02)
      assert.ok(rests, `A lintel ends in the air: ${JSON.stringify(end)}`)
    }
  }
})

test('no drawn wall of Mistweir ends just short of the next one, where light would fall between them', () => {
  for (const f of faces) for (const [i, [x, z]] of [f.a, f.b].entries()) {
    const gap = Math.min(...faces.filter(g => g !== f && Math.max(...g.high) > f.low[i]! + .05 && Math.min(...g.low) < f.high[i]! - .05)
      .map(({ a, b }) => {
        const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
        return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)
      }))
    if (gap < .002 || gap > .05) continue
    // An end inside another wall does no harm.
    const p = { x, y: (f.low[i]! + f.high[i]!) / 2, z }
    assert.ok(level.solids.some(s => s !== f.mass.solid && inside([...footprint(s)].reverse(), p)),
      `${(gap * 1000).toFixed()} mm at ${JSON.stringify(p)}`)
  }
})
