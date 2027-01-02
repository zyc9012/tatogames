import assert from 'node:assert/strict'
import { test } from 'node:test'

import { separation } from '../src/ai/navigation.ts'
import { Walker } from '../src/ai/walker.ts'
import { elevations } from '../src/maps/ashglaze/elevations.ts'
import { bodyOf } from '../src/maps/ashglaze/bodies.ts'
import { lintels, overhead, props } from '../src/maps/ashglaze/layout.ts'
import { bays, lookAt, recesses } from '../src/maps/ashglaze/looks.ts'
import { playbook as ashglaze, post } from '../src/maps/ashglaze/orders.ts'
import { attic, mx, mz, upstairs } from '../src/maps/ashglaze/plan.ts'
import { footprint, inside, topAt, type Outline, type Point } from '../src/maps/geometry.ts'
import { levels, mapIds } from '../src/maps/index.ts'
import { bodyOf as bodyAtMistweir } from '../src/maps/mistweir/bodies.ts'
import { props as propsAtMistweir } from '../src/maps/mistweir/layout.ts'
import { playbook as mistweir } from '../src/maps/mistweir/orders.ts'
import { playbook as rimewell } from '../src/maps/rimewell/orders.ts'
import { playbook as emberhalt } from '../src/maps/emberhalt/orders.ts'
import { ceilingAt, floorAt, radius, slide, surfaceAt, trace } from '../src/simulation/collision.ts'
import { crouchHeight, jumpHeight, jumpSpeed, Player, standingHeight, tick } from '../src/simulation/player.ts'
import { words } from '../src/ui/locale.ts'
import { groundPattern } from '../src/ui/radar.ts'

const playbooks = { emberhalt, ashglaze, mistweir, rimewell }
const town = levels.ashglaze
const map = town.navigation()

test('every map fits the light probes and keeps all its setups on connected, named ground', () => {
  for (const id of mapIds) {
    const level = levels[id]
    const routes = level.navigation()
    for (const { x0, z0, x1, z1 } of level.floors) {
      assert.ok(x0 >= 0 && z0 >= 0 && x1 <= level.extent.east && z1 <= level.extent.south)
    }

    const { attacks, defenses, relief, cover, patrol, formations, centres, storeys, areas, plants } = playbooks[id]
    const posts = [...attacks.flat().flatMap(a => a.approaches), ...defenses.flat(), relief.a, relief.b, ...cover.a, ...cover.b]
    const points = [...posts.map(p => p.at), ...patrol, ...formations.attacker, ...formations.defender, ...plants.a, ...plants.b]
    for (const p of points) {
      const place = `${id} ${JSON.stringify(p)}`
      assert.ok(routes.canStand(p), place)
      assert.ok(ceilingAt(level.solids, p) - floorAt(level.solids, p, .24) >= standingHeight, place)
      assert.ok(Number.isFinite(routes.walkingDistance(formations.attacker[0], p)), place)
      const zone = level.zone(p)
      assert.ok(words.en[zone] && words.zh[zone], place)
    }
    for (const lineup of defenses) {
      assert.equal(lineup.filter(p => p.mobile).length, 1)
      // A human in slot zero may leave, so the bots alone have to hold both sites.
      const held = lineup.slice(1).filter(p => !p.mobile)
        .map(({ at }) => storeys?.ward(at) ?? (separation(at, centres.a) < separation(at, centres.b) ? 'a' : 'b'))
      assert.ok(held.includes('a') && held.includes('b'), `${id} ${held.join()}`)
    }
    const device = level.round(routes, 'attacker', 1).device!
    for (const site of ['a', 'b'] as const) {
      for (const p of plants[site]) assert.equal(device.siteAt(p), site, `${id} ${JSON.stringify(p)}`)
      const { chart } = level.basement?.sites.includes(site) ? level.basement : level
      assert.equal(chart.courts[site], areas[site], 'the radar outlines where the device can be armed')
    }
  }
})

test('the plan of every map shades all of its ground, also where a slope is cut into several shades', () => {
  const size = (area: Outline) => Math.abs(area.reduce((sum, [x, z], i) => {
    const [u, w] = area[(i + 1) % area.length]!
    return sum + x * w - u * z
  }, 0)) / 2
  for (const id of mapIds) {
    const shades = [...groundPattern(levels[id]).matchAll(/<path d="([^"]*)" fill="#/g)].slice(0, 8)
    const pieces = shades.flatMap(([, d]) => d!.match(/[^MZ]+/g) ?? [])
      .map(d => d.split('L').map(p => p.split(',').map(Number) as [number, number]))
    const total = (areas: readonly Outline[]) => areas.reduce((sum, area) => sum + size(area), 0)
    assert.ok(pieces.length > levels[id].floors.length)
    assert.ok(Math.abs(total(pieces) - total(levels[id].floors.map(footprint))) < .01, id)
  }
})

test('nobody gets caught below an edge on a slope or stair, whichever side they keep to', () => {
  for (const id of mapIds) {
    const { solids, floors, basement } = levels[id]
    for (const s of new Set([...floors, ...basement?.floors ?? []].filter(s => s.dx || s.dz))) {
      const alongX = Math.abs(s.dx) > Math.abs(s.dz), edge = radius + .002
      const at = (from: number, to: number, share: number) => from + edge + (to - from - 2 * edge) * share
      for (const way of [1, -1]) for (const side of [0, .5, 1]) {
        const ahead = alongX ? { x: way, y: 0, z: 0 } : { x: 0, y: 0, z: way }, end = way > 0 ? 0 : 1
        const x = at(s.x0, s.x1, alongX ? end : side), z = at(s.z0, s.z1, alongX ? side : end)
        const player = new Player({ x, y: floorAt(solids, { x, y: topAt(s, x, z), z }, .24), z, yaw: Math.atan2(ahead.x, -ahead.z) })
        const p = player.position
        // Not where walls or goods stand on it.
        if (solids.some(o => o.bottom < p.y + standingHeight && surfaceAt(o, p) > p.y + .24)) continue
        for (let i = 0; i < 3 / tick; i++) {
          const from = { ...p }
          player.move(solids, { forward: 1, right: 0, jump: false, walk: false, crouch: false })
          if (separation(from, p) > 1e-6) continue
          // Walls and goods stop everybody. A lack of headroom would look like nothing.
          const free = { ...from }
          slide(solids, free, ahead.x * .04, ahead.z * .04, player.height, .24)
          const headroom = ceilingAt(solids, free) - floorAt(solids, free, .24)
          assert.ok(separation(from, free) < .02 || headroom > player.height - .001,
            `${id} ${JSON.stringify(from)} to ${JSON.stringify(ahead)}`)
          break
        }
      }
    }
  }
})

test('an enemy behind the cart at A can be hit beside, over and under its load', () => {
  const cart = props.find(p => p.kind === 'cart')!.solid
  const length = cart.x1 - cart.x0
  // Shots along the cart, at a height above the ground and a distance from its middle line.
  const passes = (height: number, out: number) => {
    const wall = trace(town.solids, { x: cart.x1, y: cart.bottom + height, z: (cart.z0 + cart.z1) / 2 + out }, { x: -1, y: 0, z: 0 })
    return !wall || wall.distance > length - .01
  }
  for (const [height, out] of [[1.3, -.95], [1.55, .5], [.3, 0]] as const) assert.ok(passes(height, out), `${height}, ${out}`)
  for (const [height, out] of [[1.2, 0], [1, .6], [.7, 0]] as const) assert.ok(!passes(height, out), `${height}, ${out}`)
})

test('no prop that is taller than a jump has steps to climb it by', () => {
  // Gravity takes hold on the first tick of a jump.
  const reach = jumpHeight - jumpSpeed * tick / 2
  const all = [...props.map(prop => ({ ...prop, parts: bodyOf(prop) })),
    ...propsAtMistweir.map(prop => ({ ...prop, parts: bodyAtMistweir(prop) }))]
  for (const { kind, models, solid, parts } of all) {
    const { x0, z0, x1, z1, bottom, top } = solid
    if (top - bottom < reach) continue
    const holds = parts.filter(part => part.top < top - .05).flatMap(part => {
      for (let x = x0 - .3; x < x1 + .3; x += .08) for (let z = z0 - .3; z < z1 + .3; z += .08) {
        const p = { x, y: part.top, z }
        // Even with only the edge of the feet on it, the body has to fit beside everything higher.
        if (surfaceAt(part, p) >= p.y && !parts.some(s => s.bottom < p.y + crouchHeight && surfaceAt(s, p) > p.y + .001))
          return [p.y - bottom]
      }
      return []
    })
    let height = 0
    for (const hold of holds.sort((p, q) => p - q)) if (hold < height + reach) height = hold
    assert.ok(height + reach < top - bottom, `${models?.[0]?.name ?? kind}: up ${(top - bottom).toFixed(2)} m from ${height.toFixed(2)} m`)
  }
})

test('the streets of Ashglaze keep the widths of the survey', () => {
  // West and east or north and south edges in plan units, measured across a street.
  for (const [x, z, low, high, axis, y] of [
    [338, 430, 328, 348, 'x', 1.3], [571, 270, 561, 579, 'x', 3], [597, 376, 587, 608, 'x', 3], [438, 230, 421, 456, 'x', 2.4],
    [366, 320, 349, 390, 'x', 2.3], [368, 672, 359, 377, 'x', 2.4], [560, 420, 401, 439, 'z', 3], [390, 505, 488, 524, 'z', 1.65],
    [480, 512, 499, 529, 'z', 1.7], [560, 641, 631, 651, 'z', attic], [320, 661, 653, 670, 'z', 3.5], [290, 464, 450, 478, 'z', .5],
  ] as const) {
    const eye = { x: mx(x), y: y + 1.9, z: mz(z) }
    for (const [sign, edge] of [[-1, low], [1, high]] as const) {
      const wall = trace(town.solids, eye, axis === 'x' ? { x: sign, y: 0, z: 0 } : { x: 0, y: 0, z: sign })
      const expected = Math.abs((axis === 'x' ? mx(edge) : mz(edge)) - eye[axis])
      assert.ok(wall && Math.abs(wall.distance - expected) < .32, `${x}, ${z}: ${wall?.distance} instead of ${expected}`)
    }
  }
})

// Whether a step leads through a wall that is drawn there, at knee height.
function drawnAcross(p: Point, q: Point) {
  return elevations.some(({ a, b, normal: [nx, nz], low, high }) => {
    const [before, after] = [p, q].map(o => (o.x - a[0]) * nx + (o.z - a[1]) * nz) as [number, number]
    if (before * after >= 0) return false
    const t = before / (before - after)
    const [ux, uz] = [b[0] - a[0], b[1] - a[1]]
    const s = ((p.x + (q.x - p.x) * t - a[0]) * ux + (p.z + (q.z - p.z) * t - a[1]) * uz) / (ux * ux + uz * uz)
    return s > 0 && s < 1 && p.y + .7 > low[0] + (low[1] - low[0]) * s && p.y + .7 < Math.min(...high)
  })
}

// Follow a route on foot and report every area it crosses.
function walk(...stops: Point[]) {
  const seen = new Set<string>()
  const agent = new Walker(stops[0]!, { map, posts: [stops.at(-1)!], first: 0 })
  for (const goal of stops.slice(1)) {
    const order = { investigate: goal, reload: 0 }
    let arrived = false
    for (let i = 0; i < 30 / tick && !arrived; i++) {
      const before = { ...agent.current }
      agent.step(town.solids, [], order)
      const { x, y, z } = agent.current
      assert.ok(!drawnAcross(before, agent.current), `A wall is drawn across the way at ${JSON.stringify(agent.current)}`)
      seen.add(town.zone(agent.current))
      arrived = Math.hypot(goal.x - x, goal.y - y, goal.z - z) < .5
    }
    assert.ok(arrived, `Stopped at ${JSON.stringify(agent.current)} before ${JSON.stringify(goal)}`)
  }
  return seen
}

test('the rooms of Ashglaze are through routes on both storeys', () => {
  const west = walk(post(215, 490), post(262, 566, upstairs), post(262, 650, upstairs), post(368, 680))
  for (const area of ['parlour', 'bridge', 'westRooms', 'backAlley']) assert.ok(west.has(area), area)
  const east = walk(post(490, 693), post(507, 640, attic), post(478, 612, attic), post(440, 540))
  for (const area of ['boilers', 'windowRoom']) assert.ok(east.has(area), area)
  const court = walk(post(676, 335), post(692, 372), post(712, 420), post(660, 424))
  for (const area of ['kitchen', 'study', 'long']) assert.ok(court.has(area), area)
  assert.ok(walk(post(338, 512), post(350, 483, .8), post(362, 530, .2), post(362, 604)).has('drain'))
})

test('no room of Ashglaze is open to the sky, and every lintel rests on a wall at both ends', () => {
  const indoors = new Set(['parlour', 'westRooms', 'eastRooms', 'kitchen', 'study'])
  for (const f of town.floors) {
    for (let x = f.x0 + .1; x < f.x1; x += .4) for (let z = f.z0 + .1; z < f.z1; z += .4) {
      const p = { x, y: topAt(f, x, z) + .01, z }
      if (indoors.has(town.zone(p))) assert.ok(Number.isFinite(ceilingAt(town.solids, p)), `No ceiling at ${JSON.stringify(p)}`)
    }
  }

  for (const s of lintels) {
    const { x0, z0, x1, z1 } = s
    const y = s.bottom + .1
    for (const end of x1 - x0 > z1 - z0 ? [{ ...s, x1: x0 }, { ...s, x0: x1 }] : [{ ...s, z1: z0 }, { ...s, z0: z1 }]) {
      const rests = town.solids.some(o => o !== s && !o.diagonal && o.bottom < y && o.top > y &&
        o.x0 < end.x1 + .02 && o.x1 > end.x0 - .02 && o.z0 < end.z1 + .02 && o.z1 > end.z0 - .02)
      assert.ok(rests, `A lintel ends in the air: ${JSON.stringify(end)}`)
    }
  }
})

test('the arch opens onto the long walk, and no room can be seen into over a wall', () => {
  assert.ok(map.walkingDistance(post(598, 375, 3), post(598, 415, 3)) < 8)
  assert.ok(map.walkingDistance(post(686, 266), post(598, 415, 3)) < 34)
  const eye = { ...post(490, 610, attic), y: attic + 1.6 }
  assert.ok(trace(town.solids, eye, { x: 1, y: 0, z: 0 }, 0, 3), 'the studio and the boiler stair are separate rooms')
})

test('every house wall that stops a sightline at Ashglaze has a face to draw', () => {
  const faces = elevations.filter(e => e.lot)
  let seen = 0
  for (const [i, floor] of town.floors.entries()) {
    const x = (floor.x0 + floor.x1) / 2
    const z = (floor.z0 + floor.z1) / 2
    const y = floorAt(town.solids, { x, y: floor.top + 1, z }, 0) + 1.2
    if (!map.canStand({ x, y: y - 1.2, z })) continue
    for (let k = 0; k < 16; k++) {
      const angle = i + k * Math.PI / 8
      const way = { x: Math.cos(angle), y: 0, z: Math.sin(angle) }
      const wall = trace(town.solids, { x, y, z }, way)
      if (wall?.solid.surface !== 'building') continue
      seen++
      const [px, pz] = [x + way.x * wall.distance, z + way.z * wall.distance]
      // Shops draw the back of their own windows.
      if (recesses.some(r => px > r.x0 - .01 && px < r.x1 + .01 && pz > r.z0 - .01 && pz < r.z1 + .01)) continue
      const face = faces.find(({ a, b, normal, high }) => {
        const [dx, dz] = [px - a[0], pz - a[1]]
        const [ux, uz] = [b[0] - a[0], b[1] - a[1]]
        const t = (dx * ux + dz * uz) / (ux * ux + uz * uz)
        return Math.abs(dx * normal[0] + dz * normal[1]) < .02 && t > -.02 && t < 1.02 && Math.min(...high) > y - .02
      })
      assert.ok(face, `No face at ${(px / 5 * 32 + 43).toFixed(1)}, ${(pz / 5 * 32 + 32).toFixed(1)}`)
    }
  }
  assert.ok(seen > 1000)
})

test('a wall that stands out is in sight all the way to A and to the old tree on the way to B', () => {
  const marks = elevations.filter(e => e.lot && e.floor).flatMap(({ a, b, normal, low }) => {
    const at = (t: number) => ({
      x: a[0] + (b[0] - a[0]) * t + .1 * normal[0], y: low[0] + (low[1] - low[0]) * t + 2.4, z: a[1] + (b[1] - a[1]) * t + .1 * normal[1],
    })
    const { x, z } = at(.5)
    const look = lookAt(x, z, normal)
    return look && (look.tint || look.finish !== 'lime') ? [.1, .3, .5, .7, .9].map(at) : []
  })
  const sees = (eye: Point) => marks.some(({ x, y, z }) => !trace(town.solids, eye, { x: x - eye.x, y: y - eye.y, z: z - eye.z }, 0, 1))

  const fork = post(338, 500)
  for (const stops of [[post(94, 556), fork, post(345, 360)], [fork, post(440, 505), post(535, 420), post(668, 430)]]) {
    const path = stops.slice(1).flatMap((to, i) => map.route(stops[i]!, to))
    for (const [i, to] of path.slice(1).entries()) {
      const from = path[i]!
      const steps = Math.ceil(separation(from, to) / 2)
      for (let k = 0; k < steps; k++) {
        const [x, z] = [from.x + (to.x - from.x) * k / steps, from.z + (to.z - from.z) * k / steps]
        const y = floorAt(town.solids, { x, y: Math.max(from.y, to.y) + .3, z }, 0) + 1.6
        assert.ok(sees({ x, y, z }), `Nothing to remember at ${x.toFixed(1)}, ${z.toFixed(1)}`)
      }
    }
  }
})

test('the beams, loft and trunk above the streets of Ashglaze clear a jump', () => {
  let below = 0
  for (const s of overhead) {
    for (let x = s.x0; x <= s.x1; x += .2) for (let z = s.z0; z <= s.z1; z += .2) {
      const y = floorAt(town.solids, { x, y: 2.4, z }, 0)
      const room = ceilingAt(overhead, { x, y, z }) - y
      if (!Number.isFinite(room) || !map.canStand({ x, y, z })) continue
      assert.ok(room > standingHeight + jumpHeight, `${room} m at ${x}, ${z}`)
      below++
    }
  }
  assert.ok(below > 10, `${below} places to stand below them`)
})

test('the shop windows of Ashglaze let shots in and keep players out', () => {
  for (const { a, b, depth } of [...bays.north, ...bays.south]) {
    const out = Math.sign(b[0] - a[0])
    const street = { x: (a[0] + b[0]) / 2, y: 1.65, z: a[1] + 2 * out }
    const shot = trace(town.solids, { ...street, y: 3.4 }, { x: 0, y: 0, z: -out })
    assert.ok(Math.abs(shot!.distance - 2 - depth) < 1e-6)

    const player = new Player({ ...street, yaw: out > 0 ? 0 : Math.PI })
    for (let i = 0; i < 4 / tick; i++) {
      player.move(town.solids, { forward: 1, right: 0, jump: i % 40 === 0, walk: false, crouch: i % 80 > 40 })
      assert.ok((player.position.z - a[1]) * out > .2)
    }
  }
})

test('no leap from a balcony or a crate ends on a roof', () => {
  // From the rail of a balcony over an alley, and from a case beside a shed.
  for (const [id, x, y, z, yaw] of [['ashglaze', 93.83, 6.1, 95.87, -140], ['mistweir', 70.08, 5.9, 78.59, 90]] as const) {
    const { solids } = levels[id]
    const lands = (world: typeof solids) => {
      const player = new Player({ x, y, z, yaw: yaw * Math.PI / 180 })
      for (let i = 0; i < 2 / tick; i++) {
        player.move(world, { forward: 1, right: 0, walk: false, jump: i === 20, crouch: i > 20 })
        if (player.grounded && solids.some(s => s.shut && Math.abs(surfaceAt(s, player.position) - player.position.y) < .01)) return true
      }
      return false
    }
    assert.ok(!lands(solids), id)
    assert.ok(lands(solids.map(({ shut, ...s }) => s)), `${id} without closed roofs`)
  }
})

test('the balconies of Ashglaze can be left by jumping down, but not climbed back into', () => {
  for (const [from, to] of [[post(326.5, 584, upstairs), post(326.5, 610)], [post(638, 626, attic), post(664, 645)],
    [post(622, 622, attic), post(600, 584)]] as const) {
    walk(from, to)
    assert.ok(map.walkingDistance(to, from) > 2 * map.walkingDistance(from, to))
    const player = new Player({ ...to, yaw: Math.atan2(from.x - to.x, to.z - from.z) })
    for (let i = 0; i < 6 / tick; i++) player.move(town.solids, { forward: 1, right: 0, jump: i % 40 === 0, walk: false, crouch: false })
    assert.ok(player.position.y < from.y - .9)
  }
})

test('the bridge clears the alley, and only a crouching player fits through the drain', () => {
  const alley = post(262, 612, 1)
  assert.ok(ceilingAt(town.solids, alley) - alley.y > standingHeight + .6)
  const drain = post(362, 510, .2)
  assert.equal(town.zone(drain), 'drain')
  assert.equal(town.zone(post(362, 510)), 'mid')
  const headroom = ceilingAt(town.solids, drain) - drain.y
  assert.ok(headroom > 1.21 && headroom < standingHeight)
})

test('no slope or stair in Ashglaze is too steep for the bots, and each tread is a normal step', () => {
  for (const s of town.floors) assert.ok(Math.hypot(s.dx, s.dz) < .24 / .375, JSON.stringify(s))
  const { treads } = town.chart
  for (const [i, s] of treads.entries()) {
    const next = treads[i + 1]
    if (next && Math.abs(next.x0 - s.x1) + Math.abs(next.z0 - s.z0) < 1e-6) assert.ok(Math.abs(topAt(next, 0, 0) - topAt(s, 0, 0)) < .2)
  }
})
