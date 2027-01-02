import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Box3, Group, PerspectiveCamera, Scene, SkinnedMesh, SpriteMaterial, Texture, Vector3 } from 'three'

import { Navigation } from '../src/ai/navigation.ts'
import { block } from '../src/maps/geometry.ts'
import { Character, type Motion } from '../src/render/characters/character.ts'
import { Soldier } from '../src/render/characters/soldier.ts'
import { DeathCamera } from '../src/render/death.ts'
import { gunDetail, gunRange } from '../src/render/gun-detail.ts'
import { knifeMotion } from '../src/render/knife.ts'
import { worldFov } from '../src/render/optics.ts'
import { hitHeights, intersect } from '../src/simulation/damage.ts'
import { Bot } from '../src/simulation/fighter.ts'
import { contact, hipsAt, sole, stepLengthAt } from '../src/simulation/gait.ts'
import { Player, tick } from '../src/simulation/player.ts'
import { loadAsset, loadModel, mockCanvas } from './model.ts'

const ready: Motion = {
  left: 0, forward: 0, hips: hipsAt(0, 0), stride: 0, stepLength: .42, pitch: 0, crouch: 0, air: 0, reload: 0, hit: 0, fall: 0, breath: 0,
}

function joint(model: Group, name: string) {
  const skin = model.getObjectByProperty('isSkinnedMesh', true)
  assert.ok(skin instanceof SkinnedMesh)
  const bone = skin.skeleton.bones.find(b => new RegExp(`^${name}_\\d+$`).test(b.name))
  assert.ok(bone, name)
  return bone.getWorldPosition(new Vector3())
}

// Positions are authored in metres in the bind pose. A second import-scale
// transform above the root bone would shrink the mesh on Skeleton.pose().
function displacement(mesh: SkinnedMesh) {
  const positions = mesh.geometry.getAttribute('position')
  const rest = new Vector3()
  const point = new Vector3()
  let max = 0
  for (let i = 0; i < positions.count; i++) {
    rest.fromBufferAttribute(positions, i)
    mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld)
    max = Math.max(max, point.distanceTo(rest))
  }
  return max
}

test('a planter types over its knee and stands the device on the ground ahead', async () => {
  const actor = new Character(await loadModel('attacker.glb'), await loadModel('usp.glb'), true)
  const pack = new Group()
  actor.model.position.set(12, 1.8, -4)
  actor.model.rotation.y = .7
  const plant = (share: number, tap: number) => {
    actor.pose({ ...ready, crouch: 1, pitch: -.73, tap })
    actor.plant(pack, share, .34, .07, tap)
    actor.model.updateMatrixWorld(true)
    pack.updateMatrixWorld()
    return (name: string) => pack.worldToLocal(joint(actor.model, name))
  }

  // The left fist closes round its handle. The forefinger hovers over the keys
  // and comes down with every tap.
  const up = plant(.4, 1), down = plant(.4, -1)('finger_index_2_r')
  assert.ok(!actor.gun.visible && pack.position.y > 2.3)
  const fist = up('finger_middle_1_l').add(up('hand_l')).divideScalar(2)
  assert.ok(Math.hypot(fist.x + .138, fist.z) < .05 && Math.abs(fist.y) < .03)
  assert.ok(Math.abs(down.x - .06) < .03 && Math.abs(down.y) < .04 && down.z > .03 && down.z < .08)

  plant(1, 0)
  const ahead = actor.model.worldToLocal(pack.position.clone())
  assert.ok(ahead.distanceTo(new Vector3(0, .07, .34)) < 1e-9)
})

for (const team of ['attacker', 'defender'] as const) {
  test(`${team} forearm moves the glove independently and resets to the original bind pose`, async () => {
    const actor = await loadModel(`${team}.glb`)
    const gloves = actor.getObjectByName(`${team}-gloves`)
    const legs = actor.getObjectByName(`${team}-legs`)
    assert.ok(gloves instanceof SkinnedMesh && legs instanceof SkinnedMesh)
    const arm = gloves.skeleton.bones.find(bone => /^arm_lower_l_\d+$/.test(bone.name))
    assert.ok(arm)

    arm.rotateY(.55)
    actor.updateMatrixWorld(true)
    assert.ok(displacement(gloves) > .04)
    assert.ok(displacement(legs) < .00001)

    gloves.skeleton.pose()
    actor.updateMatrixWorld(true)
    assert.ok(displacement(gloves) < .00001)
    assert.ok(displacement(legs) < .00001)
  })

  test(`${team} keeps both hands on the rifle, follows the magazine and recovers from a fall`, async () => {
    const actor = new Character(await loadModel(`${team}.glb`), await loadModel('m4a4.glb'))
    const { model, gun: rifle } = actor
    const head = model.getObjectByName(`${team}-head`)!
    const magazine = rifle.getObjectByName('Magazine')!
    const wrist = (side: string) => rifle.worldToLocal(joint(model, `hand_${side}`))
    function pose(changes: Partial<Motion>) {
      actor.pose({ ...ready, ...changes })
      model.updateMatrixWorld(true)
      return new Box3().setFromObject(head, true).getCenter(new Vector3())
    }

    const standing = pose({})
    const rear = wrist('r'), front = wrist('l')
    assert.ok(Math.abs(standing.y - 1.62) < .06)
    assert.ok(rear.z > .05 && front.z < -.16)
    const low = pose({ crouch: 1, pitch: .36 })
    assert.ok(Math.abs(low.y - 1.08) < .06)
    assert.ok(rear.distanceTo(wrist('r')) < .001 && front.distanceTo(wrist('l')) < .001)

    pose({ reload: .27 })
    const grip = magazine.worldToLocal(joint(model, 'hand_l'))
    const seated = wrist('l')
    pose({ reload: .5 })
    assert.ok(wrist('l').distanceTo(seated) > .16)
    assert.ok(grip.distanceTo(magazine.worldToLocal(joint(model, 'hand_l'))) < .001)
    assert.ok(rear.distanceTo(wrist('r')) < .001)

    assert.ok(pose({ fall: 1 }).y < .4)
    assert.ok(pose({}).distanceTo(standing) < .00001)
    assert.ok(front.distanceTo(wrist('l')) < .001)
  })

  test(`${team} works the panel without clipping the glove or leaving the crouched head volume`, async () => {
    const actor = new Character(await loadModel(`${team}.glb`), await loadModel('m4a4.glb'))
    const gloves = actor.model.getObjectByName(`${team}-gloves`)!
    const head = actor.model.getObjectByName(`${team}-head`)!
    const centre = new Vector3(0, hitHeights(1).head, 0)
    function gloveHeight(tap: number) {
      actor.pose({ ...ready, crouch: 1, pitch: -.73, tap })
      actor.model.updateMatrixWorld(true)
      assert.ok(!actor.gun.visible)
      assert.ok(new Box3().setFromObject(head, true).getCenter(new Vector3()).distanceTo(centre) < .195)
      return new Box3().setFromObject(gloves, true).min.y
    }

    const press = gloveHeight(-1)
    assert.ok(press >= .12 && press < .16 && gloveHeight(1) > press + .02)
    actor.pose(ready)
    assert.ok(actor.gun.visible)
  })

  test(`${team} carries the canister in the solved hand through wind-up and release`, async () => {
    const actor = new Character(await loadModel(`${team}.glb`), await loadModel('usp.glb'), true)
    const item = new Group()
    actor.model.position.set(12, 1.8, -4)
    actor.model.rotation.y = Math.PI / 2
    let rear = 0
    for (const [wind, swing] of [[0, 0], [1, 0], [1, .5], [1, 1]] as const) {
      actor.pose({ ...ready, toss: { item, wind, swing } })
      assert.ok(!actor.gun.visible)
      const gap = joint(actor.model, 'finger_middle_1_r').distanceTo(item.position)
      assert.ok(gap > .025 && gap < .05)
      if (wind && !swing) rear = item.position.x
    }
    assert.ok(item.position.x - rear > .45)
    actor.pose(ready)
    assert.ok(actor.gun.visible)
  })

  test(`${team} keeps the knife in the solved hand through slashes and stabs`, async () => {
    const actor = new Character(await loadModel(`${team}.glb`), await loadModel('usp.glb'), true)
    const item = await loadModel('knife.glb')
    actor.model.position.set(-2, 1.8, 8)
    actor.model.rotation.y = Math.PI / 2
    for (const cut of ['slash', 'stab'] as const) {
      const tips = []
      for (const age of [0, .0625, .125, .21875, .35, .875]) {
        actor.pose({ ...ready, knife: { item, ...knifeMotion({ cut, start: 0 }, age, false) } })
        assert.ok(!actor.gun.visible)
        const finger = item.worldToLocal(joint(actor.model, 'finger_middle_1_r'))
        assert.ok(Math.abs(finger.z) < .02 && finger.length() < .05)
        if (age === 0 || age === .21875 || age === .875) {
          const index = item.worldToLocal(joint(actor.model, 'finger_index_0_r'))
          const pinky = item.worldToLocal(joint(actor.model, 'finger_pinky_0_r'))
          assert.equal(pinky.z < index.z, cut === 'stab' && age === .21875)
        }
        tips.push(item.localToWorld(new Vector3(0, 0, -.299)))
      }
      // Local forward is now world +X; a slash travels across world Z.
      if (cut === 'stab') assert.ok(tips[3]!.x > tips[0]!.x + .15)
      else assert.ok(tips[3]!.z < tips[0]!.z - .3)
    }
    actor.pose(ready)
    assert.ok(actor.gun.visible)
  })
}

test('the distant rifle resolves for zoom, animation and higher resolution without flickering at the boundary', async () => {
  const awp = await loadAsset('awp.glb')
  const actor = new Character(await loadModel('defender.glb'), awp.scene)
  const camera = new PerspectiveCamera()
  const select = gunDetail([awp])
  const magazine = actor.gun.getObjectByName('Magazine')!
  function detailed(distance: number, level: 0 | 1 | 2 = 0, motion: Partial<Motion> = {}, height = 1080) {
    actor.pose({ ...ready, boltProgress: 1, ...motion })
    actor.model.updateMatrixWorld()
    camera.fov = worldFov(level ? 1 : 0, level)
    camera.updateProjectionMatrix()
    camera.position.copy(actor.gun.position)
    camera.position.z += distance
    select(actor.gun, camera, gunRange(camera, height), actor.gunMoving)
    return magazine.visible
  }

  assert.ok(detailed(9) && !detailed(12) && !detailed(9) && detailed(7))
  assert.ok(!detailed(15) && detailed(15, 1))
  assert.ok(!detailed(50, 1) && detailed(50, 2))
  assert.ok(!detailed(12) && detailed(12, 0, {}, 1800))
  assert.ok(!detailed(30) && detailed(30, 0, { reload: .5 }))
  assert.ok(!detailed(30) && detailed(30, 0, { boltProgress: .5 }))
  assert.ok(!detailed(30))
})

test('the death camera pulls back behind the player and keeps the fallen body in frame', async t => {
  mockCanvas(t)
  const floor = block('paving', -6, -6, 6, 6, -1, 0)
  const player = new Player({ x: 0, y: 0, z: 0, yaw: 0 })
  const camera = new PerspectiveCamera(69, 16 / 9, .048, 295)
  const view = new DeathCamera([floor], player)
  const soldier = new Soldier(new Scene(), await loadModel('attacker.glb'), new Map([['USP', await loadModel('usp.glb')]]),
    [floor], new Texture(), new SpriteMaterial(), await loadModel('knife.glb'))
  const { model, gun } = soldier.actor
  const head = model.getObjectByName('attacker-head')!
  const heights = []
  for (const time of [0, .4, .8, 2.9]) {
    soldier.fall(player, view.frame(camera, time, false))
    camera.updateMatrixWorld()
    model.updateMatrixWorld(true)
    const point = new Box3().setFromObject(head, true).getCenter(new Vector3())
    heights.push(point.y)
    point.project(camera)
    assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && point.z < 1)
    assert.ok(model.visible && !gun.visible)
    assert.ok(time ? camera.position.z > 1.5 : camera.position.z > 0 && camera.position.z < 1)
  }
  assert.ok(heights[0]! > 1.5 && heights[1]! < 1.3 && heights[2]! < .4)
  assert.equal(heights[2], heights[3])
})

test('the death camera keeps clearance in a low corner and stays still with reduced motion', () => {
  const world = [
    block('paving', -6, -6, 6, 6, -1, 0), block('wall', -6, .34, 6, .56, 0, 4),
    block('wall', .34, -6, .56, 6, 0, 4), block('deck', -6, -6, 6, 6, 1.9, 2.3),
  ]
  const player = new Player({ x: 0, y: 0, z: 0, yaw: 0 })
  const view = new DeathCamera(world, player)
  const camera = new PerspectiveCamera()
  for (let i = 0; i <= 20; i++) {
    view.frame(camera, i / 20, false)
    const { x, y, z } = camera.position
    assert.ok(x < .24 && z < .24 && y < 1.8 && y > .1)
    assert.ok(camera.position.distanceTo(player.eye) > .5)
  }
  view.frame(camera, 0, true)
  const start = camera.position.clone()
  const facing = camera.quaternion.clone()
  view.frame(camera, 2.9, true)
  assert.ok(start.equals(camera.position) && facing.equals(camera.quaternion))
})

test('a wall beside a clear fall switches shoulders instead of pushing the lens into the body', () => {
  const world = [block('paving', -6, -6, 6, 6, -1, 0), block('wall', -1, -6, -.34, 6, 0, 4)]
  const view = new DeathCamera(world, new Player({ x: 0, y: 0, z: 0, yaw: 0 }))
  const camera = new PerspectiveCamera()
  view.frame(camera, 1, false)
  assert.ok(camera.position.x > 0 && camera.position.z > 1.5)
})

// A steady run along a way in degrees to the left. Each cycle lands both boots.
function runner(actor: Character, speed: number, degrees: number, crouch = 0, rise = 0) {
  const way = degrees * Math.PI / 180, hips = hipsAt(speed, way), facing = Math.cos(way - hips)
  const stepLength = stepLengthAt({ speed, facing, crouch, rise })
  const along = { left: Math.sin(way), forward: Math.cos(way) }
  function at(cycle: number) {
    const travel = 2 * stepLength * cycle
    actor.model.position.set(travel * along.left, travel * rise, travel * along.forward)
    actor.pose({
      ...ready, left: speed * along.left, forward: speed * along.forward, hips, stepLength, crouch,
      stride: 2 * Math.PI * cycle, incline: { left: rise * along.left, forward: rise * along.forward },
    })
    actor.model.updateMatrixWorld(true)
    const [hip, knee, ankle, ball] = ['leg_upper_l', 'leg_lower_l', 'ankle_l', 'ball_l'].map(name => joint(actor.model, name))
    const bend = knee!.clone().sub(hip!).angleTo(ankle!.clone().sub(knee!))
    return { ball: ball!, ankle: ankle!, bend, other: joint(actor.model, 'ankle_r') }
  }
  return { at, stand: contact({ speed, stepLength, facing, crouch, rise }) }
}

test('a boot stays where it lands until it leaves, whichever way a soldier goes', async () => {
  const actor = new Character(await loadModel('attacker.glb'), await loadModel('m4a4.glb'))
  const legs = actor.model.getObjectByName('attacker-legs')!
  for (const [speed, way, crouch, rise] of [
    [1.4, 0], [2.4, 0], [4.2, 0], [5.6, 0], [3.4, 90], [3.4, -90], [4.2, 150], [4.2, 180], [1.9, 0, 1], [4.2, 0, 0, .25], [4.2, 0, 0, -.25],
  ] as const) {
    const label = `${speed} m/s, ${way}°, crouch ${crouch ?? 0}, rise ${rise ?? 0}`
    const { at, stand } = runner(actor, speed, way, crouch, rise)
    const landed = at(.3 * stand).ball
    for (const part of [.5, .7, .9, .99]) {
      const { ball, bend } = at(part * stand)
      const slip = Math.hypot(ball.x - landed.x, ball.z - landed.z)
      assert.ok(slip < .003, `${label}: slides ${slip.toFixed(3)} at ${part}`)
      assert.ok(bend > .05, `${label}: overstretched at ${part}`)
      if (rise) continue
      const lowest = new Box3().setFromObject(legs, true).min.y
      assert.ok(Math.abs(lowest) < .008, `${label}: sole at ${lowest.toFixed(3)}`)
    }
  }
})

test('a run swings the legs far past each other and folds the one in the air', async () => {
  const { at, stand } = runner(new Character(await loadModel('defender.glb'), await loadModel('m4a4.glb')), 4.2, 0)
  const cycle = Array.from({ length: 32 }, (_, i) => at(i / 32))
  const apart = cycle.map(({ ankle, other }) => Math.abs(ankle.z - other.z))
  assert.ok(Math.max(...apart) > .6 && Math.min(...apart) < .1)
  assert.ok(Math.max(...cycle.map(({ ankle }) => ankle.y)) > .3)
  assert.ok(Math.max(...cycle.map(({ bend }) => bend)) > 1.6 && at(.98 * stand).bend < .5)
  // No boot jumps as it lands or leaves.
  for (const edge of [0, stand]) assert.ok(at(edge - .001).ankle.distanceTo(at(edge + .001).ankle) < .012)
})

test('a soldier rises evenly on a stair, with each boot on a tread and the hits where it is seen', async t => {
  mockCanvas(t)
  const tread = .3, riser = .18, count = 12, top = count * riser
  const bed = { ...block('paving', 0, -2, count * tread, 2, -1, 0), dx: riser / tread }
  const floors = [block('paving', -4, -2, 0, 2, -1, 0), bed, block('paving', count * tread, -2, 9, 2, -1, top)]
  const treads = Array.from({ length: count }, (_, i) =>
    block('step', i * tread, -2, (i + 1) * tread, 2, -.01, (i + 1) * riser))
  const world = [...floors, ...treads]
  const assignment = { map: new Navigation(floors, floors, { flights: [bed] }), posts: [{ x: 8, y: top, z: 0 }], first: 0 }
  const bot = new Bot({ x: -3, y: 0, z: 0, team: 'attacker', slot: 0, assignment }, 'normal')
  const soldier = new Soldier(new Scene(), await loadModel('attacker.glb'), new Map([['USP', await loadModel('usp.glb')]]),
    world, new Texture(), new SpriteMaterial(), await loadModel('knife.glb'))
  const { model } = soldier.actor

  let landed = 0, last: Vector3[] = []
  for (let i = 0; i < 4 / tick && bot.position.x < count * tread - .1; i++) {
    bot.move(world, [], { reload: 0 })
    soldier.pose(bot, false, 0, 1, false, false, 1)
    model.updateMatrixWorld(true)
    const { x, y } = model.position
    const balls = ['ball_l', 'ball_r'].map(name => joint(model, name))
    if (x > .1) {
      assert.ok(Math.abs(y - x * bed.dx) < 1e-6, `the body leaps to ${y.toFixed(2)} at ${x.toFixed(2)}`)
      const shot = intersect({ x, y: y + hitHeights(0).head, z: 6 }, { x: 0, y: 0, z: -1 }, bot)
      assert.equal(shot.zone, 'head')
    }
    for (const [side, ball] of balls.entries()) {
      // A boot that has not moved since the last tick stands on something.
      if (!last[side] || ball.distanceTo(last[side]) > .001 || ball.x < 0 || ball.x > count * tread) continue
      landed++
      const above = ball.y - sole.flat - Math.ceil(ball.x / tread) * riser
      assert.ok(Math.abs(above) < .005, `a boot ${above.toFixed(3)} above its tread at ${ball.x.toFixed(2)}`)
    }
    last = balls
  }
  assert.ok(bot.position.x > count * tread - .1 && landed > 12)
})

test('soldiers who share a skin move on their own', async () => {
  const source = await loadModel('attacker.glb')
  const rifle = await loadModel('m4a4.glb')
  const standing = new Character(source, rifle), low = new Character(source, rifle)
  standing.pose(ready)
  standing.model.updateMatrixWorld(true)
  const head = joint(standing.model, 'head_0')
  low.pose({ ...ready, crouch: 1, pitch: -.4 })
  low.model.updateMatrixWorld(true)
  assert.ok(head.distanceTo(joint(standing.model, 'head_0')) < .00001)
  assert.ok(head.y - joint(low.model, 'head_0').y > .4)
  assert.ok(joint(source, 'head_0').y > 1.7)
})

test('a climber moves up by its limbs in turn, and each that holds stays on one rung', async () => {
  const actor = new Character(await loadModel('attacker.glb'), await loadModel('ak-47.glb'))
  const gap = .28
  const places = (rise: number) => {
    actor.pose({ ...ready, climb: { hold: 1, rise, gap, armed: false } })
    actor.model.position.y = rise * gap
    actor.model.updateMatrixWorld(true)
    return ['hand_l', 'hand_r', 'ankle_l', 'ankle_r'].map(name => joint(actor.model, name))
  }

  const turns = [0, 0, 0, 0]
  for (let rise = 0; rise < 12; rise += .5) {
    const before = places(rise), after = places(rise + .4)
    const still = before.map((p, i) => p.distanceTo(after[i]!) < .012)
    still.forEach((held, i) => { if (held) turns[i]!++ })
    // The left hand goes with the right foot, a little ahead of it.
    assert.ok(still.includes(true) && !(still[0] && (still[1] || still[2])) && !(still[3] && (still[1] || still[2])), `${still} at ${rise}`)
    for (const [i, p] of before.entries()) if (still[i]) {
      const rung = (p.y + (i < 2 ? .06 : -.1)) / gap
      assert.ok(Math.abs(rung - Math.round(rung)) < .05,
        `${i} is ${(gap * (rung - Math.round(rung)) * 100).toFixed(1)} cm off its rung at ${rise}`)
    }
  }
  assert.deepEqual(turns, [8, 8, 8, 8])
  assert.ok(actor.gun.visible && actor.gun.getWorldPosition(new Vector3()).z < joint(actor.model, 'spine_3').z)
})
