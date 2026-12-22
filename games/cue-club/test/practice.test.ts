import assert from 'node:assert/strict'
import { test } from 'node:test'

import { ball, canPlace, maxSpeed, maxSpin, minimumTop, objectPath, Simulation, type Hit } from '../src/simulation/physics.ts'
import { Practice } from '../src/gameplay/practice.ts'
import { adjustSpin, aim, followThrough, Stroke } from '../src/simulation/stroke.ts'
import { halfLength, halfWidth, headSpot, pockets, radius, snookerTable } from '../src/simulation/table.ts'

const centre = { angle: 0, side: 0, top: 0 }
const silent = () => {}

test('only a forward stroke through the ball fires, with power set by speed rather than backswing', () => {
  const stroke = new Stroke()
  assert.equal(stroke.move(-100, 10, 1), undefined)
  assert.equal(stroke.move(60, 30, 1), undefined)
  assert.equal(stroke.move(-45, 70, 1), undefined)
  assert.equal(stroke.move(15, 90, 1), undefined)

  const gentle = stroke.move(-30, 130, 1)!
  assert.equal(stroke.move(-20, 135, 1), undefined)
  stroke.move(30, 150, 1)
  const fast = stroke.move(-30, 166, 1)!

  assert.ok(gentle > 0 && fast > gentle * 2)
})

test('an elevated stroke follows through without driving the tip into the bed, then withdraws', () => {
  const stroke = { ...aim(), elevation: 1.2, top: -maxSpin }
  const pull = (seconds: number) => followThrough(stroke, maxSpeed, seconds, radius)
  const deepest = pull(0.08)!
  assert.ok(deepest < pull(0)!)
  const reach = radius * Math.sqrt(1 - stroke.top ** 2) + 0.008 + deepest
  const height = radius * (1 + stroke.top * Math.cos(stroke.elevation)) + reach * Math.sin(stroke.elevation)
  assert.ok(height >= 0.0054)
  assert.ok(pull(0.24)! > 0)
  assert.equal(pull(0.4), null)
})

test('a hard break spreads the pack without penetration and settles identically at 30 and 144 Hz', () => {
  function run(hz: number) {
    const sim = new Simulation()
    const original = structuredClone(sim.balls)
    const hits: Hit[] = []
    sim.strike({ ...centre, speed: maxSpeed })

    for (let i = 0; i < 15 * hz && sim.moving; i++) sim.advance(1 / hz, hit => hits.push(hit))

    assert.equal(hits[0]?.type, 'ball')
    assert.equal(hits[0]?.target, 1)
    assert.equal(hits[0]?.clusterSize, original.length)
    assert.ok(hits.some(hit => hit.type === 'rail'))
    assert.ok(!sim.moving)

    const moved = sim.balls.slice(1).filter(b => {
      const start = original[b.id]!
      return Math.hypot(b.x - start.x, b.z - start.z) > 0.1
    })
    assert.ok(moved.length >= 10)

    for (const b of sim.balls) {
      if (b.pocket === null) assert.ok(canPlace(sim.balls, b.id, b))
    }

    return sim.balls
  }

  assert.deepEqual(run(30), run(144))
})

test('an isolated hard hit reports a single pair, not a rack impact', () => {
  const sim = new Simulation([ball(0, 0, 0.2), ball(1, 0, -0.04)])
  const hits: Hit[] = []
  sim.strike({ ...centre, speed: maxSpeed })
  sim.advance(0.03, hit => hits.push(hit))

  assert.equal(hits.length, 1)
  assert.equal(hits[0]!.clusterSize, 2)
})

test('draw and follow change cue ball travel, and side spin reverses rail deflection', () => {
  function afterContact(top: number) {
    const sim = new Simulation([ball(0, 0, 0.2), ball(1, 0, -0.04)])
    sim.strike({ ...centre, top, speed: 2.85 })
    sim.advance(0.48, silent)
    return sim.balls[0]!.vz
  }

  assert.ok(afterContact(-0.5) > 0.4)
  assert.ok(Math.abs(afterContact(0)) < 0.1)
  assert.ok(afterContact(0.5) < -0.4)

  for (const side of [-1, 1]) {
    const sim = new Simulation([ball(0, 0, 0.18)])
    const cue = aim()
    cue.angle = Math.PI / 2
    adjustSpin(cue, side * 180, 0, sim.balls[0]!)
    sim.strike({ ...cue, speed: 3 })
    sim.advance(0.28, silent)

    assert.ok(sim.balls[0]!.vx < 0)
    assert.ok(sim.balls[0]!.vz * side > 0.3)
  }
})

test('full tip offset supports 0–200% spin without changing launch speed or the retry setup', () => {
  const game = new Practice()
  game.aim.angle = Math.PI / 4
  adjustSpin(game.aim, 120, 160, game.cue)
  const tip = { ...game.aim }

  game.strike(4)
  const baseline = game.cue
  assert.ok(Math.abs(baseline.side - 2.43) < 1e-9)
  assert.ok(Math.abs(Math.hypot(baseline.rollX, baseline.rollZ) - 3.24) < 1e-9)

  for (const strength of [0, 0.5, 1, 1.5, 2]) {
    game.undo()
    assert.deepEqual(game.aim, tip)
    game.strike(4, strength)

    assert.equal(game.cue.vx, baseline.vx)
    assert.equal(game.cue.vz, baseline.vz)
    for (const component of ['rollX', 'rollZ', 'side'] as const) {
      assert.ok(Math.abs(game.cue[component] - baseline[component] * strength) < 1e-9)
    }
  }
})

test('spin gain and physical tip limits are checked independently', () => {
  const sim = new Simulation()

  for (const spinStrength of [-0.05, 2.05, NaN]) {
    assert.throws(() => sim.strike({ ...centre, speed: 4, spinStrength }), RangeError)
  }
  assert.throws(() => sim.strike({ ...centre, speed: 4, top: 0.6, spinStrength: 0 }), RangeError)
  assert.throws(() => sim.strike({ ...centre, speed: 4, elevation: Math.PI / 2 }), RangeError)
})

test('side deflects away from the tip, curves back on the cloth and can reverse with steep draw', () => {
  for (const sign of [-1, 1]) {
    const cue = ball(0, 0, 0.4)
    const sim = new Simulation([cue])
    sim.strike({ ...centre, side: 0.34 * sign, elevation: Math.PI / 12, speed: 2.5 })
    assert.ok(cue.vx * sign < 0)
    sim.advance(0.4, silent)
    assert.ok(cue.x * sign > 0.01 && cue.vz < 0)

    const game = new Practice()
    game.aim.elevation = 78 * Math.PI / 180
    game.aim.side = 0.34 * sign
    game.aim.top = -0.38
    game.strike(2.5)
    assert.ok(game.cue.vz < 0)
    game.advance(0.6, silent)
    assert.ok(game.cue.vz > 0 && game.cue.x * sign > 0.1)
    game.undo()
    assert.equal(game.aim.elevation, 78 * Math.PI / 180)
  }
})

test('one stroke model distinguishes a jump from a shallow, soft or off-centre stroke', () => {
  const firm = { ...centre, elevation: Math.PI / 4, speed: 7 }
  const takeoff = (shot: typeof firm, snooker = false) => {
    const sim = new Simulation([ball(0, 0, 0)], snooker ? snookerTable : undefined)
    sim.strike(shot)
    return sim.balls[0]!.vy
  }
  assert.equal(takeoff({ ...firm, elevation: Math.PI / 12 }), 0)
  assert.equal(takeoff({ ...firm, speed: 3 }), 0)
  assert.equal(takeoff({ ...firm, side: 0.36, top: -0.35 }), 0)
  assert.ok(takeoff(firm) > takeoff({ ...firm, side: 0.1 }))
  assert.ok(takeoff({ ...firm, speed: 8 }) > takeoff(firm))
  assert.equal(takeoff(firm, true), 0)
})

test('a jump clears the blocker only with enough power, and landing does not count as a rail', () => {
  function jump(speed: number, hz: number) {
    const balls = [ball(0, 0, 0.7), ball(1, 0, 0.2), ball(2, 0, -0.68)]
    const sim = new Simulation(balls)
    const shot = { ...centre, elevation: Math.PI / 4, speed }
    const line = objectPath(balls, shot, sim.table)!
    assert.equal(line.target.id, 2)
    const hits: Hit[] = []
    sim.strike(shot)
    let peak = 0
    for (let i = 0; i < 20 * hz && sim.moving; i++) {
      sim.advance(1 / hz, hit => hits.push(hit))
      peak = Math.max(peak, balls[0]!.height)
    }
    assert.ok(!sim.moving)
    assert.equal(hits[0]!.type, 'ball')
    assert.equal(hits[0]!.target, speed === 7 ? 2 : 1)
    assert.equal(peak > 2 * radius, speed === 7)
    assert.equal(balls[0]!.height, 0)
    return balls
  }

  jump(3, 60)
  assert.deepEqual(jump(7, 30), jump(7, 144))
})

test('the guide does not extend a steep shot past its stopping point', () => {
  const balls = [ball(0, 0, 0.6), ball(1, 0, -0.6)]
  const sim = new Simulation(balls)
  const shot = { ...centre, top: -0.4, speed: 3.5, elevation: 80 * Math.PI / 180 }
  assert.equal(objectPath(balls, shot, sim.table), null)
  sim.strike(shot)
  sim.advance(8, () => assert.fail('a short shot should not contact anything'))
  assert.ok(!sim.moving)
})

test('a slow ball can hang on the shelf or roll off its rounded lip', () => {
  for (const speed of [0.06, 0.07]) {
    const cue = ball(0, 0.61, 0)
    const sim = new Simulation([cue])
    sim.strike({ ...centre, angle: Math.PI / 2, speed })
    sim.advance(2, silent)
    assert.ok(cue.x < pockets[4]!.x - pockets[4]!.drop)
    assert.equal(cue.pocket, speed === 0.06 ? null : 4)
  }
})

test('cushion clearance opens up centre and then draw, with room at pocket mouths', () => {
  const edge = halfWidth - radius
  const floor = (gap: number) => minimumTop({ x: edge - gap, z: 0.4 }, -Math.PI / 2)
  assert.ok(floor(0) > floor(0.01) && floor(0.01) > 0)
  assert.ok(floor(0.02) < 0 && floor(0.02) > floor(0.03))
  assert.ok(floor(0.03) > -maxSpin)
  assert.equal(floor(0.05), -maxSpin)

  for (const sign of [-1, 1]) {
    const across = -sign * Math.PI / 2
    const end = { x: 0.2, z: sign * (halfLength - radius) }
    assert.ok(Math.abs(minimumTop({ x: sign * edge, z: -0.4 }, across) - floor(0)) < 1e-9)
    assert.ok(Math.abs(minimumTop(end, sign > 0 ? 0 : Math.PI) - floor(0)) < 1e-9)

    const mouth = { x: sign * 0.61, z: 0.015 }
    assert.equal(minimumTop(mouth, across), -maxSpin)
    assert.ok(minimumTop(mouth, Math.atan2(-sign * 0.035, 0.046)) > -maxSpin)
  }
})

test('a rear ball limits centre and draw progressively on all three practice tables', () => {
  for (const mode of ['eight', 'nine', 'snooker'] as const) {
    const game = new Practice(mode)
    const diameter = 2 * game.table.radius
    const position = { x: 0.24, z: 0 }
    const behind = (gap: number) => game.place(1, { x: position.x, z: diameter + gap })
    assert.ok(behind(0))
    game.aim.top = -maxSpin
    const preview = game.shotAim(position)
    assert.ok(preview.top > 0)
    assert.ok(game.place(0, position))
    assert.deepEqual(game.shotAim(), preview)
    assert.throws(() => game.simulation.strike({ ...centre, speed: 2 }), RangeError)

    game.strike(2)
    assert.ok(game.cue.rollZ < 0)
    game.advance(0.08, silent)
    assert.deepEqual(game.shotAim(), preview)
    game.undo()
    assert.deepEqual(game.shotAim(), preview)

    for (const angle of [Math.PI / 2, Math.PI]) {
      game.aim.angle = angle
      assert.equal(game.shotAim().top, -maxSpin)
    }
    game.aim.angle = 0
    assert.ok(behind(0.015))
    const partial = game.shotAim()
    assert.ok(partial.top < 0 && partial.top > -maxSpin)
    assert.ok(behind(0.05))
    assert.equal(game.shotAim().top, -maxSpin)
    assert.ok(behind(0))
    game.remove(1)
    assert.equal(game.shotAim().top, -maxSpin)
  }
})

test('side spin can bypass an offset rear ball, but cannot push the tip through it', () => {
  const game = new Practice('snooker')
  const { radius } = game.table
  const angle = 0.83
  const sin = Math.sin(angle)
  const cos = Math.cos(angle)
  assert.ok(game.place(0, { x: 0, z: 0.4 }))
  assert.ok(game.place(1, {
    x: radius * (0.84 * cos - 1.86 * sin),
    z: 0.4 + radius * (0.84 * sin + 1.86 * cos),
  }))

  game.aim.angle = angle
  const move = (dx: number, dy: number) => adjustSpin(game.aim, dx, dy, game.cue, game.table, game.balls)
  move(-60, 64)
  const clear = game.shotAim()
  assert.equal(clear.top, -0.32)
  move(120, 0)
  const raised = game.shotAim()
  assert.ok(raised.top > 0 && raised.side > 0)
  assert.equal(game.aim.top, raised.top)
  assert.throws(() => game.simulation.strike({ ...clear, side: raised.side, speed: 2 }), RangeError)

  move(500, 500)
  const tip = game.shotAim()
  assert.ok(tip.top > 0 && tip.side > 0)
  assert.ok(Math.abs(Math.hypot(tip.side, tip.top) - maxSpin) < 1e-9)
  assert.ok(tip.elevation <= 35 * Math.PI / 180 + 1e-9)
})

test('the tighter of a cushion and a rear ball wins for each shaft offset', () => {
  const game = new Practice()
  const edge = halfWidth - radius
  const angle = -0.5
  assert.ok(game.place(0, { x: edge, z: 0.2 }))
  assert.ok(game.place(1, { x: edge, z: 0.2 + 2 * radius }))
  game.aim.angle = angle
  game.aim.top = -0.45

  game.aim.side = -0.2
  assert.ok(game.shotAim().top > 0)
  assert.equal(minimumTop(game.cue, angle, -0.2), -maxSpin)
  game.aim.side = 0.2
  const floor = minimumTop(game.cue, angle, 0.2)
  assert.ok(floor > game.aim.top && floor < 0)
  assert.equal(game.shotAim().top, floor)
})

test('turning along a frozen rail toward the same-side corner restores the selected draw', () => {
  for (const sign of [-1, 1]) {
    const game = new Practice()
    const cue = { x: sign * (halfWidth - radius), z: 0.4 }
    const pocket = pockets.find(p => Math.sign(p.x) === sign && p.z < 0)!
    assert.ok(game.place(0, cue))
    game.aim.top = -0.4
    game.aim.angle = -sign * Math.PI / 2
    assert.ok(game.shotAim().top > 0)

    const corner = Math.atan2(pocket.x - cue.x, cue.z - pocket.z)
    for (const angle of [0, sign * Math.PI / 2, corner]) {
      game.aim.angle = angle
      assert.equal(game.shotAim().top, -0.4)
    }

    game.strike(2)
    assert.ok(game.cue.rollZ > 0)
    game.undo()
    assert.equal(game.shotAim().top, -0.4)
  }
})

test('an oblique cue has different clearance on each side of the ball', () => {
  const game = new Practice()
  assert.ok(game.place(0, { x: halfWidth - radius, z: 0.4 }))
  game.aim.angle = -Math.PI / 4
  const centreHeight = game.shotAim().top

  adjustSpin(game.aim, -60, 200, game.cue)
  const { angle, top, side } = game.shotAim()
  assert.ok(top < 0 && centreHeight > 0)
  assert.throws(() => game.simulation.strike({ angle, top, side: -side, speed: 2 }), RangeError)

  adjustSpin(game.aim, 120, 200, game.cue)
  assert.ok(game.aim.top > centreHeight)
  game.strike(2)
  assert.ok(game.cue.side > 0 && game.cue.rollZ < 0)
})

test('a frozen cue ball raises the actual shot and retry without losing the open-table selection', () => {
  const game = new Practice()
  game.aim.angle = -Math.PI / 2
  const point = { x: halfWidth - radius, z: 0.4 }
  const preview = game.shotAim(point)
  assert.ok(preview.top > 0)
  assert.ok(game.place(0, point))
  assert.deepEqual(game.shotAim(), preview)
  assert.throws(() => game.simulation.strike({ ...centre, angle: game.aim.angle, speed: 2 }), RangeError)

  game.aim.top = -maxSpin
  const raised = game.shotAim()
  game.strike(2)
  assert.ok(game.cue.rollX < 0)
  game.advance(0.1, silent)
  assert.deepEqual(game.shotAim(), raised)
  game.undo()
  assert.deepEqual(game.shotAim(), raised)

  assert.ok(game.place(0, { x: 0, z: 0.4 }))
  assert.equal(game.shotAim().top, -maxSpin)
})

test('spin input slides along the rail limit and stays inside the tip circle', () => {
  const game = new Practice()
  assert.ok(game.place(0, { x: 0, z: halfLength - radius }))
  const floor = game.shotAim().minTop
  adjustSpin(game.aim, 0, -1, game.cue)
  assert.ok(game.aim.top > floor)

  for (const direction of [-1, 1]) {
    adjustSpin(game.aim, direction * 500, 500, game.cue)
    const { side, top } = game.aim
    assert.equal(top, floor)
    assert.ok(side * direction > 0)
    assert.ok(Math.abs(Math.hypot(side, top) - maxSpin) < 1e-9)
  }

  game.strike(2, 2)
  assert.ok(game.cue.rollZ < 0 && game.cue.side > 0)
})

test('older profiles drop the graphics preset but keep layouts and practice preferences on save', async t => {
  const key = 'cue-club.v1'
  const layout = [{ x: 0, z: 0.4 }, { x: -0.1, z: 0 }, ...Array(14).fill(null)]
  const settings = { sound: false, sensitivity: 1, power: 1, spinStrength: 0.75, invert: true, follow: false, layout }
  const store = new Map([[key, JSON.stringify({ ...settings, quality: 'performance' })]])
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')

  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (name: string) => store.get(name) ?? null,
      setItem: (name: string, value: string) => store.set(name, value),
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  })

  const { profile, save, layoutKey } = await import('../src/profile.ts')
  assert.equal(profile.spinStrength, settings.spinStrength)
  assert.equal(profile.cueDots, false)
  assert.equal(profile.aimGuide, false)
  assert.deepEqual(profile[layoutKey()], layout)

  profile.discipline = 'nine'
  assert.equal(profile[layoutKey()], null)
  const nineLayout = [{ x: 0.1, z: 0.15 }, ...Array(9).fill(null)]
  profile[layoutKey()] = nineLayout
  profile.cueDots = true
  profile.aimGuide = true
  for (const spinStrength of [0, 1, 1.25, 2]) {
    profile.spinStrength = spinStrength
    save()
    assert.deepEqual(JSON.parse(store.get(key)!), {
      ...settings, spinStrength, cueDots: true, aimGuide: true, discipline: 'nine', nineLayout, snookerLayout: null,
    })
  }
  profile.discipline = 'snooker'
  const snookerLayout = [{ x: 0.75, z: 1.51 }, ...Array(21).fill(null)]
  profile[layoutKey()] = snookerLayout
  save()
  assert.deepEqual(JSON.parse(store.get(key)!).snookerLayout, snookerLayout)
  assert.deepEqual(profile.nineLayout, nineLayout)
  assert.deepEqual(profile.layout, layout)
})

test('all six mouths accept a clean shot while a clipped side jaw can reject one', () => {
  for (const [index, p] of pockets.entries()) {
    const sim = new Simulation([ball(0, 0, 0)])
    sim.strike({ ...centre, speed: 4, angle: Math.atan2(p.x, -p.z) })
    sim.advance(2, silent)

    assert.equal(sim.balls[0]!.pocket, index)
    assert.ok(!sim.moving)
  }

  const sim = new Simulation([ball(0, 0, 0.045)])
  const contacts: string[] = []
  sim.strike({ ...centre, speed: 3, angle: Math.PI / 2 })
  sim.advance(0.6, hit => contacts.push(hit.type))
  assert.deepEqual(contacts, ['rail'])
  assert.ok(sim.balls[0]!.vx < 0)
})

test('placement respects the jaws, the lip and occupied spots, including after a scratch', () => {
  const game = new Practice()
  assert.equal(game.place(0, game.balls[8]!), false)
  assert.equal(game.place(0, pockets[4]!), false)
  assert.equal(game.place(0, { x: halfWidth - radius / 2, z: 0.4 }), false)
  assert.ok(game.place(0, { x: 0.61, z: 0.015 }))

  game.place(2, { x: 0, z: headSpot })
  game.aim.angle = Math.PI / 2
  game.strike(1)
  game.advance(2, silent)

  assert.equal(game.result, 'scratch')
  assert.equal(game.cue.pocket, null)
  assert.ok(canPlace(game.balls, 0, game.cue))
  assert.notEqual(game.cue.z, headSpot)
})

test('a practice clearance waits for the shot to settle and restores the opening rack in each discipline', () => {
  for (const mode of ['eight', 'nine', 'snooker'] as const) {
    const game = new Practice(mode)
    // The middle balls in a nine-ball diamond can change places on each break.
    const positions = () => game.balls.map(({ x, z }) => [x, z]).sort()
    const opening = positions()
    game.straight()
    game.strike(2.5)
    game.advance(0.9, silent)
    assert.equal(game.balls[1]!.pocket, 4)
    assert.ok(game.rolling)

    game.advance(5, silent)
    assert.equal(game.result, 'clear')
    assert.ok(game.canStrike)
    assert.equal(game.shots, 0)
    assert.equal(game.speed, 0)
    assert.deepEqual(game.aim, aim())
    assert.ok(game.balls.every(b => b.pocket === null))
    assert.deepEqual(positions(), opening)
  }
})

test('a wrong call or scratch cannot strand an empty rack, and retry still restores the final shot', () => {
  for (const top of [0, 0.5]) {
    const game = new Practice()
    game.straight()
    game.strike(0.3)
    game.advance(5, silent)
    assert.equal(game.shots, 1)

    game.call = { ball: 1, pocket: 0 }
    game.aim.top = top
    const before = structuredClone(game.balls)
    const potted: number[] = []
    game.strike(3)
    game.advance(10, hit => {
      if (hit.type === 'pocket') potted.push(hit.ball)
    })
    assert.deepEqual(potted, top ? [1, 0] : [1])
    assert.equal(game.result, 'clear')
    assert.equal(game.shots, 0)

    game.undo()
    assert.equal(game.shots, 1)
    assert.deepEqual(game.balls, before)
    assert.deepEqual(game.call, { ball: 1, pocket: 0 })
    assert.equal(game.aim.top, top)
  }
})

test('a cue-only drill stays empty after a stroke', () => {
  const game = new Practice()
  for (const b of game.balls.slice(1)) game.remove(b.id)
  game.strike(0.3)
  game.advance(5, silent)
  assert.equal(game.result, null)
  assert.ok(game.balls.slice(1).every(b => b.pocket !== null))
})

function callDrill() {
  const game = new Practice()
  game.straight()
  // Keep a second ball away from the shot so the call does not end the rack.
  assert.ok(game.place(2, { x: -0.42, z: 0.92 }))
  return game
}

test('a cut calls the pocket along the impact normal and a retry follows the new angle', () => {
  const game = callDrill()
  game.balls[1] = ball(1, 0, 0)
  // Cut 60 degrees to send the object ball straight across to the side pocket.
  game.balls[0] = ball(0, -2 * radius - 0.2, 0.2 * Math.sqrt(3))
  game.aim.angle = Math.PI / 6
  const setup = structuredClone(game.balls)
  assert.deepEqual(game.automaticCall, { ball: 1, pocket: 4 })
  assert.deepEqual(game.balls, setup)

  game.strike(3.5)
  assert.equal(game.automaticCall, null)
  assert.deepEqual(game.previous!.call, { ball: 1, pocket: 4 })
  game.advance(15, silent)
  assert.equal(game.result, 'made')

  game.undo()
  assert.deepEqual(game.automaticCall, { ball: 1, pocket: 4 })
  game.aim.angle += Math.PI
  assert.equal(game.automaticCall, null)
})

test('the same target can be cut to either corner, but a manual call stays locked', () => {
  const game = callDrill()
  game.aim.angle = Math.PI / 2 + 0.105
  assert.deepEqual(game.automaticCall, { ball: 1, pocket: 3 })
  game.aim.angle = Math.PI / 2 - 0.105
  assert.deepEqual(game.automaticCall, { ball: 1, pocket: 5 })

  game.call = { ball: 1, pocket: 0 }
  game.aim.angle = Math.PI / 2
  assert.equal(game.automaticCall, null)
  game.strike(2.5)
  game.advance(15, silent)
  assert.equal(game.result, 'missed')
  game.undo()
  assert.deepEqual(game.call, { ball: 1, pocket: 0 })
})

test('a ball on a pocket shelf is not auto-called through a cushion', () => {
  const game = new Practice()
  game.straight()
  assert.ok(game.place(0, { x: 0.6, z: -0.16 }))
  assert.ok(game.place(1, { x: 0.615, z: -0.043 }))
  game.aim.angle = Math.atan2(0.015, -0.117)
  assert.equal(game.automaticCall, null)
  assert.equal(objectPath(game.balls, game.shotAim(), game.table), null)

  const hits: Hit[] = []
  game.strike(2)
  game.advance(1, hit => hits.push(hit))
  assert.equal(hits[0]?.type, 'rail')
})

test('a target frozen to its blocker has no free path to paint on the cloth', () => {
  const game = new Practice()
  game.straight()
  const target = game.balls[1]!
  assert.ok(game.place(2, { x: target.x + 2 * radius, z: target.z }))
  assert.equal(objectPath(game.balls, game.shotAim(), game.table), null)
  game.remove(2)
  assert.equal(objectPath(game.balls, game.shotAim(), game.table)?.target, target)
})

test('the practice guide follows the first cut on each table, stopping at a ball, jaw or pocket', () => {
  for (const mode of ['eight', 'nine', 'snooker'] as const) {
    const game = new Practice(mode)
    game.straight()
    const { balls, table } = game
    const { radius, pockets } = table
    const path = () => objectPath(balls, game.shotAim(), table)
    const pocket = pockets[4]!
    assert.ok(Math.abs(path()!.x - (pocket.x - pocket.drop)) < 1e-8)
    assert.ok(game.place(2, { x: 0.36, z: 0 }))
    assert.ok(Math.abs(path()!.x - (0.36 - 2 * radius)) < 1e-8)
    game.aim.angle += 0.055
    const before = structuredClone(balls)
    const line = path()!
    assert.equal(line.target.id, 1)
    assert.deepEqual(balls, before)

    game.strike(3)
    game.advance(0.18, silent)
    const { vx, vz } = balls[1]!
    assert.ok(vx > 0 && vz < 0)
    assert.ok(Math.abs((line.x - before[1]!.x) * vz - (line.z - before[1]!.z) * vx) < 1e-8)
  }
})

test('a retry restores the entire shot setup, including spin and the called pocket', () => {
  const game = callDrill()
  game.call = { ball: 1, pocket: 4 }
  game.aim.top = -0.25
  const original = structuredClone(game.balls)

  game.strike(2.5)
  game.advance(9, silent)
  assert.equal(game.result, 'made')
  assert.equal(game.balls[1]!.pocket, 4)

  game.undo()
  assert.equal(game.aim.top, -0.25)
  assert.deepEqual(game.call, { ball: 1, pocket: 4 })
  assert.deepEqual(game.balls, original)
  assert.equal(game.shots, 0)

  game.call.pocket = 2
  game.strike(2.5)
  game.advance(9, silent)
  assert.equal(game.result, 'missed')
})
