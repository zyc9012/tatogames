import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test, type TestContext } from 'node:test'
import {
  Box3, DepthTexture, DirectionalLight, Group, LessEqualCompare, Matrix4, Mesh, MeshStandardMaterial,
  PerspectiveCamera, PointLight, Raycaster, RedFormat, SkinnedMesh, Sprite, Texture, Vector3, WebGLRenderTarget, type Object3D,
} from 'three'

import { block, doorLeaf } from '../src/maps/geometry.ts'
import { sites, solids, starts } from '../src/maps/emberhalt/layout.ts'
import { hour } from '../src/maps/emberhalt/lighting.ts'
import { emberhaltNavigation, emberhaltRound } from '../src/maps/emberhalt/navigation.ts'
import { Weapon } from '../src/render/actors.ts'
import { Brass } from '../src/render/brass.ts'
import { Disruptor, DisruptorModel } from '../src/render/device.ts'
import { Impacts } from '../src/render/effects.ts'
import { gunDetail, gunRange } from '../src/render/gun-detail.ts'
import { reloads, sample } from '../src/render/hands/reload.ts'
import { fitScopeGlass, markerScale, nearPlane, worldFov } from '../src/render/optics.ts'
import { worldGun } from '../src/render/pickups.ts'
import { awp, Firearm, firearms, m4a4 } from '../src/simulation/firearm.ts'
import { Flight } from '../src/simulation/flight.ts'
import { Grenade } from '../src/simulation/grenades.ts'
import type { ScopeLevel } from '../src/simulation/inventory.ts'
import { tick } from '../src/simulation/player.ts'
import { Round } from '../src/simulation/round.ts'
import { equippedRound, lying } from './loadout.ts'
import { loadAsset, loadModel, mockCanvas } from './model.ts'

const idle = { forward: 0, right: 0, walk: false, crouch: false, jump: false, aim: false, fire: false, reload: false }

async function rig(context: TestContext) {
  mockCanvas(context)
  const [pistol, eagle, ak, carbine, sniper, arms, knife, disruptor, grenades] = await Promise.all([
    loadModel('usp.glb'), loadModel('desert-eagle.glb'), loadModel('ak-47.glb'), loadModel('m4a4.glb'), loadModel('awp.glb'),
    loadModel('arms.glb'), loadModel('knife.glb'), loadModel('disruptor.glb'), loadModel('grenades.glb'),
  ])
  fitScopeGlass(sniper)
  return new Weapon({
    USP: pistol, 'Desert Eagle': eagle, 'AK-47': ak, M4A4: carbine, AWP: sniper,
  }, knife, new DisruptorModel(disruptor), grenades, arms, new Texture(), hour.sunlight)
}

type Side = 'Left' | 'Right'

function joint(weapon: Weapon, side: Side, name: string) {
  const node = weapon.scene.getObjectByName(`${side}Arm`)?.getObjectByName(name)
  assert.ok(node, `${side} ${name}`)
  return node
}
const wrist = (weapon: Weapon, side: Side) => joint(weapon, side, 'Hand').getWorldPosition(new Vector3())
const fingertip = (weapon: Weapon, side: Side, digit: string) => joint(weapon, side, `${digit}3`).localToWorld(new Vector3(0, -.004, -.016))
function glove(weapon: Weapon, side: Side) {
  const mesh = weapon.scene.getObjectByName(`${side}Arm`)!.getObjectsByProperty('isSkinnedMesh', true)
    .find(mesh => mesh instanceof SkinnedMesh && !Array.isArray(mesh.material) && mesh.material.name === 'Glove')
  assert.ok(mesh instanceof SkinnedMesh)
  mesh.boundingSphere = mesh.boundingBox = null
  return mesh
}

test('spectating follows the teammate’s gun, bolt and reload without operating their inventory', async t => {
  const weapon = await rig(t)
  const view = new PerspectiveCamera()
  const game = emberhaltRound(emberhaltNavigation(), 'defender', 1)
  const pose = () => {
    view.position.copy(game.viewer.body.eye)
    return weapon.pose(game, view, 0, game.time, false, solids)
  }
  game.inventory.counts.he = 1
  game.step({ ...idle, action: 'he' })
  assert.ok(pose() && weapon.grenades.hand.visible)

  game.human.takeBlast(300)
  game.step(idle)
  assert.equal(pose(), false)
  game.step({ ...idle, jump: true })
  const first = game.spectating!
  first.inventory.issue(awp)
  assert.ok(first.guard.gun.fire(game.time, true))
  const rifle = weapon.scene.getObjectByName('AWP')!
  assert.ok(pose() && rifle.visible && !weapon.grenades.hand.visible)
  assert.equal(game.ammo, 4)
  while (first.guard.gun.boltProgress(game.time) < .52) game.step({ ...idle, fire: true, reload: true })
  assert.ok(pose() && rifle.getObjectByName('Bolt')!.position.z > .08)
  assert.equal(game.shots, 0)
  assert.equal(game.inventory.grenade, 'he')
  assert.equal(first.inventory.reload, 0)

  game.step({ ...idle, jump: true })
  const next = game.spectating!
  assert.notEqual(next, first)
  next.inventory.counts.flash = 1
  next.inventory.stepGear({ ...idle, action: 'flash' }, game.time)
  assert.ok(pose() && weapon.grenades.hand.visible && !rifle.visible)
  assert.ok(weapon.grenades.hand.getObjectByName('flash')!.visible)
  assert.equal(game.ammo, 0)
  assert.equal(game.inventory.grenade, 'he')

  next.inventory.stepGear({ ...idle, action: 'last' }, game.time)
  next.guard.gun.ammo = 0
  next.guard.order.reload = .44
  const pistol = weapon.scene.getObjectByName('USP')!
  assert.ok(pose() && pistol.visible && !rifle.visible)
  assert.ok(pistol.getObjectByName('Magazine')!.position.y < -.18)
  assert.equal(game.ammo, 0)

  next.inventory.equip('knife')
  assert.ok(pose() && weapon.scene.getObjectByName('Knife')!.visible)
  assert.ok(!pistol.visible && !weapon.grenades.hand.visible)
  assert.equal(game.inventory.grenade, 'he')

  game.device!.operator = next
  assert.equal(pose(), false)
  for (const bot of game.bots) if (bot.team === game.human.team) bot.takeBlast(300)
  game.step(idle)
  assert.equal(game.spectating, undefined)
  assert.equal(pose(), false)
})

test('planting types with the right hand, holds on with the left and slides the aerials out in turn', async t => {
  const weapon = await rig(t)
  const game = emberhaltRound(emberhaltNavigation(), 'attacker', 1)
  const view = new PerspectiveCamera(69, 16 / 9)
  for (const bot of game.bots) bot.blindUntil = Infinity
  Object.assign(game.player.position, sites.a)
  const model = weapon.scene.getObjectByName('Device')!
  const right = () => model.worldToLocal(wrist(weapon, 'Right')), left = () => model.worldToLocal(wrist(weapon, 'Left'))
  const rods = [1, 2, 3, 4].map(i => model.getObjectByName(`Rod${i}`)!), home = rods.map(rod => rod.position.clone())
  const out = () => rods.map((rod, i) => rod.position.distanceTo(home[i]!))
  const step = (input: object) => {
    game.step({ ...idle, ...input })
    assert.ok(weapon.pose(game, view, 0, game.time, false, solids))
  }

  step({ action: 'device' })
  assert.ok(model.visible && !weapon.scene.getObjectByName('USP')!.visible)
  const handle = right(), other = left()
  assert.ok(handle.clone().setX(-handle.x).distanceTo(other) < 1e-6 && handle.x > .15)
  while (game.device!.elapsed < 1.1) step({ fire: true })
  assert.ok(right().distanceTo(handle) > .08 && left().distanceTo(other) < 1e-6)
  assert.ok(out()[0]! > .06 && out()[1]! > .03 && out()[3]! < .001)
  while (game.device!.elapsed < 2.9) step({ fire: true })
  assert.ok(out().every(length => length > .065) && right().distanceTo(handle) < .001)
  for (let i = 0; i < 32; i++) step({})
  assert.ok(out().every(length => length < .001))
})

test('the device stands on the ground once it is armed and lies there when dropped', async t => {
  const pen = new Proxy({}, { get: () => () => undefined, set: () => true })
  mockCanvas(t, pen)
  const game = emberhaltRound(emberhaltNavigation(), 'attacker', 1), device = game.device!
  const disruptor = new Disruptor(new DisruptorModel(await loadModel('disruptor.glb')))
  const floor = block('paving', -5, -5, 5, 5, -1, 0), position = { x: 1, y: 0, z: 2 }
  const box = (state: typeof device.state) => {
    device.state = state
    disruptor.update(game, [floor], 0, 1, [], true, 1)
    disruptor.group.updateMatrixWorld()
    const bounds = new Box3().setFromObject(disruptor.group.children[0]!, true)
    assert.ok(Math.abs(bounds.min.y) < .002 && bounds.getCenter(new Vector3()).setY(0).distanceTo(position) < .07, state.kind)
    return bounds.max.y
  }
  const flight = new Flight([position]), place = { position: flight.position, access: position, yaw: .7 }
  const standing = box({ ...place, kind: 'armed', site: 'a', deadline: 40 })
  assert.ok(box({ ...place, kind: 'dropped', flight, exclude: undefined }) < standing / 2)
})

test('the arm has a normal, a place on its map and full weights at every vertex', async () => {
  const arms = await loadModel('arms.glb')
  const meshes = arms.getObjectsByProperty('isSkinnedMesh', true)
  assert.equal(meshes.length, 2)
  for (const mesh of meshes) {
    assert.ok(mesh instanceof SkinnedMesh && mesh.skeleton.bones.length === 17)
    const { normal, uv, skinWeight, position } = mesh.geometry.attributes
    assert.ok(normal && uv && skinWeight && position)
    // Light on a vertex without a normal is undefined, which the later passes spread to a black square.
    for (let i = 0; i < position.count; i++) {
      assert.ok(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) < .02)
      assert.ok(Math.min(uv.getX(i), uv.getY(i)) >= 0 && Math.max(uv.getX(i), uv.getY(i)) <= 1)
      assert.ok(Math.abs(skinWeight.getX(i) + skinWeight.getY(i) + skinWeight.getZ(i) + skinWeight.getW(i) - 1) < .02)
    }
  }
})

test('the left hand carries each magazine out and back, and a hand works every action', async t => {
  const weapon = await rig(t)
  const view = new PerspectiveCamera(69, 16 / 9)
  for (const spec of Object.values(firearms)) {
    const game = new Round([], [], starts.long)
    game.inventory.issue(spec)
    game.inventory.active!.ammo = 0
    const model = weapon.scene.getObjectByName(spec.name)!
    const magazine = model.getObjectByName('Magazine')!, bolt = model.getObjectByName(spec.slot === 'secondary' ? 'Slide' : 'Bolt')!
    const at = (share: number) => {
      game.inventory.reload = (1 - share) * spec.reloadTime
      assert.ok(weapon.pose(game, view, 0, 0, true, []))
    }
    const { left, action, magazine: path } = reloads[spec.name]
    const [, grab = 0, drop = 0, reach = 0, loose = 0] = left
    // Wherever the hand is fixed to something, its wrist keeps its place on it.
    const follows = (side: Side, part: Object3D, from: number, to: number) => {
      at(from)
      const place = part.worldToLocal(wrist(weapon, side))
      let travel = 0
      const start = part.getWorldPosition(new Vector3())
      for (let share = from; share <= to; share += .01) {
        at(share)
        assert.ok(part.worldToLocal(wrist(weapon, side)).distanceTo(place) < 1e-5, `${spec.name} ${share}`)
        travel = Math.max(travel, part.getWorldPosition(new Vector3()).distanceTo(start))
      }
      return travel
    }

    assert.ok(follows('Left', magazine, grab, drop) > .2, spec.name)
    at(grab)
    const box = new Box3().setFromObject(magazine, true).expandByScalar(.02)
    for (const digit of ['Thumb', 'Index', 'Middle']) {
      assert.ok(box.containsPoint(fingertip(weapon, 'Left', digit)), `${spec.name} ${digit}`)
    }
    // The magazine is exchanged where nobody sees it.
    const lowest = Math.min(...path.map(([, , down]) => down!))
    const swap = path.find(([, , down]) => down === lowest)![0]!
    at(swap)
    assert.ok(magazine instanceof Mesh)
    const point = new Vector3()
    let top = -Infinity
    for (let i = 0; i < magazine.geometry.getAttribute('position').count; i += 3) {
      top = Math.max(top, magazine.getVertexPosition(i, point).applyMatrix4(magazine.matrixWorld).project(weapon.camera).y)
    }
    assert.ok(top < -1, `${spec.name} ${top}`)

    if (spec === awp) {
      const open = action[1]![0]!, shut = action.at(-1)![0]!
      let back = 0
      for (let share = open; share <= shut; share += .01) {
        at(share)
        if (bolt.position.z < .001) continue
        back = Math.max(back, bolt.position.z)
        const tip = bolt.worldToLocal(fingertip(weapon, 'Right', 'Index'))
        assert.ok(tip.distanceTo(new Vector3(.066, -.034, -.025)) < .03)
      }
      assert.ok(back > .09)
    } else assert.ok(follows('Left', bolt, reach, loose) > (spec.slot === 'secondary' ? .004 : .05), spec.name)
  }
})

test('no magazine comes out through the side of its gun on its way out and in', async t => {
  const weapon = await rig(t)
  const view = new PerspectiveCamera(69, 16 / 9)
  for (const spec of Object.values(firearms)) {
    const game = new Round([], [], starts.long)
    game.inventory.issue(spec)
    game.inventory.active!.ammo = 0
    const magazine = weapon.scene.getObjectByName(spec.name)!.getObjectByName('Magazine')!
    const body = weapon.scene.getObjectByName(spec.name)!.getObjectByName('Receiver')!
    assert.ok(magazine instanceof Mesh)
    const at = (share: number) => {
      game.inventory.reload = (1 - share) * spec.reloadTime
      assert.ok(weapon.pose(game, view, 0, 0, true, []))
      weapon.scene.updateMatrixWorld()
    }

    // The middle and both sides of the magazine at some heights below its top.
    at(0)
    const vertices = Array.from({ length: magazine.geometry.getAttribute('position').count },
      (_, i) => magazine.getVertexPosition(i, new Vector3()))
    const top = Math.max(...vertices.map(({ y }) => y)), unit = magazine.getWorldScale(new Vector3()).y
    const rows = [.02, .045].map(depth => {
      const row = new Box3().setFromPoints(vertices.filter(({ y }) => Math.abs(top - y - depth / unit) < .012 / unit))
      const middle = row.getCenter(new Vector3())
      return [middle, middle.clone().setX(row.min.x), middle.clone().setX(row.max.x)] as const
    })
    const { left: [, grab = 0, drop = 0] } = reloads[spec.name]
    for (let share = grab; share <= drop; share += .01) {
      at(share)
      for (const row of rows) {
        const [middle, ...sides] = row.map(point => magazine.localToWorld(point.clone()))
        for (const side of sides) {
          const ray = new Raycaster(middle, side.clone().sub(middle!).normalize(), 0, side.distanceTo(middle!) - .004)
          assert.equal(ray.intersectObject(body).length, 0, `${spec.name} ${share}`)
        }
      }
    }
  }
})

test('the hand below a rifle is in line with its forearm and turns thumb up on its way back from the action', async t => {
  const weapon = await rig(t)
  const view = new PerspectiveCamera(69, 16 / 9)
  for (const spec of Object.values(firearms)) {
    const game = new Round([], [], starts.long)
    game.inventory.issue(spec)
    game.inventory.active!.ammo = 0
    const hand = joint(weapon, 'Left', 'Hand'), forearm = joint(weapon, 'Left', 'Forearm')
    const thumb = new Vector3(), back = new Vector3()
    const at = (share: number) => {
      game.inventory.reload = share && (1 - share) * spec.reloadTime
      assert.ok(weapon.pose(game, view, 0, 0, true, []))
      thumb.setFromMatrixColumn(hand.matrixWorld, 0).negate()
    }

    if (spec.slot === 'primary') {
      at(0)
      forearm.getWorldDirection(back)
      const sideways = Math.asin(back.dot(thumb)), bend = back.angleTo(hand.getWorldDirection(new Vector3()))
      assert.ok(Math.abs(sideways) < .3 && bend < .5, `${spec.name} ${sideways} ${bend}`)
    }
    const [, , , , loose = 0, home] = reloads[spec.name].left
    if (!home) continue
    // The shortest turn from above the gun to below it could lead thumb down as well.
    for (let share = loose; share < home; share += .01) {
      at(share)
      assert.ok(thumb.y > -.2, `${spec.name} ${share} ${thumb.y}`)
    }
  }
})

test('a pistol with rounds left keeps its slide and the other hand below it', async t => {
  const weapon = await rig(t)
  const view = new PerspectiveCamera(69, 16 / 9)
  const game = new Round([], [], starts.long)
  const slide = weapon.scene.getObjectByName('USP')!.getObjectByName('Slide')!
  const height = (ammo: number) => {
    game.inventory.active!.ammo = ammo
    game.inventory.reload = (1 - .72) * firearms.USP.reloadTime
    assert.ok(weapon.pose(game, view, 0, 0, true, []))
    return slide.worldToLocal(wrist(weapon, 'Left')).y
  }
  assert.ok(height(5) < height(0) - .02)
  assert.equal(slide.position.z, .034)
  height(5)
  assert.ok(slide.position.z < 1e-6)
})

test('firing moves the slide and the handle of the AK, but not the charging handle of the M4A4', async t => {
  const weapon = await rig(t)
  const travel = (name: 'USP' | 'AK-47' | 'M4A4') => {
    const game = new Round([], [], starts.long)
    game.inventory.issue(firearms[name])
    game.step({ ...idle, fire: true })
    weapon.pose(game, new PerspectiveCamera(), 0, game.time, false, [])
    return weapon.scene.getObjectByName(name)!.getObjectByName(name === 'USP' ? 'Slide' : 'Bolt')!.position.z
  }
  assert.ok(travel('USP') > .02 && travel('AK-47') > .03)
  assert.ok(travel('M4A4') < 1e-6)
})

test('the tracks of a reload pass through their keys and rest between equal ones', () => {
  const track = [[0, 0], [.2, 1], [.5, 1], [1, 0]]
  for (const [time, value] of track) assert.ok(Math.abs(sample(track, time!)[0]! - value!) < 1e-12)
  for (let time = .2; time <= .5; time += .05) assert.equal(sample(track, time)[0], 1)
  for (let time = 0; time <= 1; time += .01) assert.ok(sample(track, time)[0]! >= 0 && sample(track, time)[0]! <= 1)
})

// The knife, the frame of the wrist that carries it and its point.
function bladed(weapon: Weapon) {
  const knife = weapon.scene.getObjectByName('Knife')!
  const blade = knife.getObjectByName('Blade')
  assert.ok(blade instanceof Mesh)
  return { knife, blade, fist: knife.children[0]!, tip: () => blade.localToWorld(new Vector3(0, 0, -.299)) }
}

test('the low knife guard leaves the aiming lane clear with a closed fist and straight wrists', async t => {
  const weapon = await rig(t)
  const game = new Round(solids, [], starts.long)
  game.step({ ...idle, action: 'knife' })
  for (let i = 0; i < 20; i++) game.step(idle)
  weapon.pose(game, new PerspectiveCamera(69, 16 / 9), 0, game.time, false, solids)
  const { blade, tip } = bladed(weapon)
  const grip = blade.getWorldPosition(new Vector3())
  // NDC +Y is up. The point lies near the centre but below the reticle, both
  // fists in the lowest quarter.
  const point = tip().project(weapon.camera), fist = grip.clone().project(weapon.camera)
  assert.ok(Math.abs(point.x) < .15 && point.y < -.15 && point.y > -.4)
  const other = fingertip(weapon, 'Left', 'Middle').project(weapon.camera)
  assert.ok(fist.x > .25 && fist.y < -.5 && fist.y > -1)
  assert.ok(other.x < -.15 && other.y < -.5 && other.y > -1)

  for (const side of ['Left', 'Right'] as const) {
    const back = joint(weapon, side, 'Forearm').getWorldDirection(new Vector3())
    assert.ok(back.angleTo(joint(weapon, side, 'Hand').getWorldDirection(new Vector3())) < .4, side)
  }

  // The handle is enclosed all round, not just overlapped in projection.
  const hand = glove(weapon, 'Right')
  for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const direction = new Vector3(x, y, 0).transformDirection(blade.matrixWorld)
    const hit = new Raycaster(grip, direction).intersectObject(hand)[0]
    assert.ok(hit && hit.distance > .006 && hit.distance < .045, `${x} ${y}`)
  }
})

test('the knife hand opens for the turn and closes again when a stab is interrupted', async t => {
  const weapon = await rig(t)
  const game = new Round(solids, [], starts.long)
  const view = new PerspectiveCamera(69, 16 / 9)
  // How far the middle finger is from the palm.
  const open = () => {
    assert.ok(weapon.pose(game, view, 0, game.time, false, solids))
    return joint(weapon, 'Right', 'Hand').worldToLocal(fingertip(weapon, 'Right', 'Middle')).distanceTo(new Vector3(0, -.02, -.065))
  }

  game.step({ ...idle, action: 'knife' })
  for (let i = 0; i < 20; i++) game.step(idle)
  const closed = open()
  game.step({ ...idle, aim: true })
  for (let i = 0; i < 4; i++) game.step(idle)
  assert.ok(open() > closed + .015)
  game.step({ ...idle, action: 'secondary' })
  game.step({ ...idle, action: 'knife' })
  for (let i = 0; i < 20; i++) {
    game.step(idle)
    assert.equal(game.strikes.length, 0)
  }
  assert.ok(Math.abs(open() - closed) < 1e-9)
})

test('the knife stays low while running and reverses only for the forward thrust', async t => {
  const weapon = await rig(t)
  const game = new Round(solids, [], starts.long)
  const view = new PerspectiveCamera()
  const { knife, blade, fist, tip } = bladed(weapon)
  const light = weapon.scene.children.find(node => node instanceof PointLight)
  assert.ok(light instanceof PointLight)
  const pose = () => assert.ok(weapon.pose(game, view, 0, game.time, false, solids))
  // The blade leaves the fist at the thumb, or at the little finger once it is reversed.
  const reversed = () => {
    const { x } = fist.worldToLocal(tip())
    assert.ok(Math.abs(x) > .1)
    return x > 0
  }
  game.step({ ...idle, fire: true })
  pose()
  assert.ok(light.intensity > 0)
  game.step({ ...idle, action: 'knife' })
  for (let i = 0; i < 24; i++) game.step({ ...idle, forward: 1 })

  const point = new Vector3()
  for (const aspect of [16 / 9, 1, 9 / 16]) {
    view.aspect = aspect
    game.player.stride = Math.PI / 2
    pose()
    assert.ok(knife.visible && !weapon.scene.getObjectByName('USP')!.visible)
    const sight = new Raycaster(new Vector3(), new Vector3(0, 0, -1))
    assert.equal(sight.intersectObjects([knife, glove(weapon, 'Left'), glove(weapon, 'Right')]).length, 0)
    const box = new Box3()
    for (let i = 0; i < blade.geometry.getAttribute('position').count; i++) {
      blade.getVertexPosition(i, point).applyMatrix4(blade.matrixWorld).project(weapon.camera)
      box.expandByPoint(point)
    }
    assert.ok(Math.max(-box.min.x, box.max.x) < 1 && box.max.y < -.1 && box.min.y > -1.2, `${aspect}`)
  }

  view.aspect = 16 / 9
  for (const stab of [false, true]) {
    for (let i = 0; i < 48; i++) game.step(idle)
    pose()
    const before = tip()
    assert.ok(!reversed())
    game.step({ ...idle, fire: !stab, aim: stab })
    for (let i = 0; i < 16 && !game.strikes.length; i++) {
      game.step(idle)
      if (stab && i === 8) {
        pose()
        assert.ok(reversed())
        assert.equal(game.strikes.length, 0)
      }
    }
    assert.equal(game.strikes.length, 1)
    pose()
    if (stab) {
      assert.ok(tip().z < before.z - .1 && reversed())
      // The point meets the reticle, with the arm coming from the lower right.
      const hit = tip().project(weapon.camera)
      assert.ok(Math.hypot(hit.x, hit.y) < .02)
      const grip = blade.getWorldPosition(new Vector3()).project(weapon.camera)
      const arm = joint(weapon, 'Right', 'Forearm').localToWorld(new Vector3(0, 0, .2)).project(weapon.camera)
      assert.ok(grip.x > .1 && arm.x > grip.x && arm.y < grip.y - .5)
    } else {
      assert.ok(tip().x < before.x - .1 && !reversed())
    }
    assert.equal(light.intensity, 0)
  }
})

test('the pin stays in the other hand, and a thrown grenade has lost its lever, too', async t => {
  const weapon = await rig(t)
  const game = equippedRound(solids, [], starts.long)
  const view = new PerspectiveCamera(69, 16 / 9)
  const { hand, world } = weapon.grenades
  const pin = () => hand.getObjectByName('flash')!.getObjectByName('flashPin')!
  const step = (input: object, count: number) => {
    for (let i = 0; i < count; i++) {
      game.step({ ...idle, ...input })
      assert.ok(weapon.pose(game, view, 0, game.time, false, []))
    }
  }
  const left = weapon.scene.getObjectByName('LeftArm')!

  step({ action: 'flash' }, 1)
  step({}, 30)
  assert.ok(pin().visible && !left.visible)
  step({ fire: true }, 12)
  const gap = fingertip(weapon, 'Left', 'Index').distanceTo(pin().localToWorld(new Vector3(-.0235, .0664, .0117)))
  assert.ok(pin().visible && left.visible && gap < .025)
  step({ fire: true }, 20)
  assert.ok(!pin().visible && !left.visible)

  for (let i = 0; i < 12 && !game.grenades.length; i++) game.step(idle)
  assert.equal(game.grenades.length, 1)
  game.drops.push({ ...lying(starts.long), grenade: 'flash' } as typeof game.drops[number])
  weapon.grenades.update(game, game.time, 1)
  const shown = world.children.filter(model => model.visible)
  const parts = shown.map(model => model.children.filter(part => part.visible).length)
  assert.deepEqual(parts.sort(), [1, 3])
})

test('the wrists stay nearly straight while a grenade is held, loses its pin and is thrown', async t => {
  const weapon = await rig(t)
  const view = new PerspectiveCamera(69, 16 / 9)
  const bend = (side: Side) => joint(weapon, side, 'Forearm').getWorldDirection(new Vector3())
    .angleTo(joint(weapon, side, 'Hand').getWorldDirection(new Vector3()))
  for (const kind of ['he', 'flash', 'smoke'] as const) for (const throwing of [{ fire: true }, { aim: true }]) {
    const game = equippedRound(solids, [], starts.long)
    Object.assign(game.inventory.counts, { he: 1, flash: 1, smoke: 1 })
    const step = (input: object) => {
      game.step({ ...idle, ...input })
      assert.ok(weapon.pose(game, view, 0, game.time, false, []))
      // The gun comes back as soon as the grenade has left.
      if (game.inventory.grenade) for (const side of ['Left', 'Right'] as const) {
        const shown = weapon.scene.getObjectByName(`${side}Arm`)!.visible
        assert.ok(!shown || bend(side) < .5, `${side} ${kind} ${bend(side)}`)
      }
    }
    step({ action: kind })
    for (let i = 0; i < 30; i++) step({})
    assert.ok(game.inventory.grenade === kind && bend('Right') < .2, `${kind} ${bend('Right')}`)
    for (let i = 0; i < 40; i++) step(throwing)
    for (let i = 0; i < 12 && !game.grenades.length; i++) step({})
    assert.equal(game.grenades.length, 1)
  }
})

test('world canisters and burst pulses can exceed a single belt and return to their pools', async t => {
  const weapon = await rig(t)
  const game = emberhaltRound(emberhaltNavigation(), 'attacker', 1)
  const view = new PerspectiveCamera()
  const effects = new Impacts(solids, hour.sunlight, new Texture())
  for (const thrower of [game.human, ...game.bots]) {
    game.grenades.push(new Grenade({ kind: 'he', strength: 'mixed' }, thrower, solids, 0))
  }
  const pool = weapon.grenades
  pool.update(game, 0, 1)
  assert.equal(pool.world.children.filter(m => m.visible).length, 10)
  for (const item of game.grenades) item.burst = 1
  pool.update(game, 1, 1)
  assert.ok(pool.world.children.every(m => !m.visible))
  const visible = () => effects.group.children.filter(o => o instanceof Sprite && o.visible)
  effects.update(1, game.grenades, true, view, .001)
  assert.equal(visible().length, 10)
  effects.update(2, [], true, view, .001)
  assert.equal(visible().length, 0)
})

test('the hand layer skips empty rows without clipping raised gear or a muzzle flash', async t => {
  const weapon = await rig(t)
  const game = equippedRound([], [], starts.long)
  const view = new PerspectiveCamera(69, 16 / 9)
  const height = 1161
  const point = new Vector3()
  const pose = (time: number) => {
    assert.ok(weapon.pose(game, view, 0, time, false, []))
    const rows = weapon.layerHeight(height)
    let highest = 0
    weapon.scene.traverseVisible(part => {
      if (!(part instanceof Mesh)) return
      const count = part.geometry.getAttribute('position').count
      for (let i = 0; i < count; i++) {
        part.getVertexPosition(i, point).applyMatrix4(part.matrixWorld).project(weapon.camera)
        if (Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) <= 1) {
          highest = Math.max(highest, (point.y + 1) * height / 2)
        }
      }
    })
    assert.ok(highest > 0 && rows >= Math.min(height, highest + 1))
    return rows
  }

  assert.ok(pose(1) < height * .6)
  game.inventory.reload = .55 * m4a4.reloadTime
  pose(2)
  game.inventory.reload = 0
  assert.ok(game.inventory.active!.fire(3, true))
  assert.equal(pose(3), height)
  for (const item of ['knife', 'he'] as const) {
    game.inventory.equip(item)
    game.inventory.draw = 0
    assert.ok(pose(4) < height * .6)
  }
})

test('the view-model shadow follows the sun through reloads', async t => {
  const weapon = await rig(t)
  const rifle = weapon.scene.getObjectByName('M4A4')!
  const game = equippedRound([], [], starts.long)
  const view = new PerspectiveCamera()
  weapon.resizeShadow(1536)
  const key = weapon.scene.children.find(o => o instanceof DirectionalLight && o.castShadow)
  assert.ok(key instanceof DirectionalLight)

  const point = new Vector3()
  for (const [pitch, yaw, reload] of [[0, 0, 0], [1.2, .8, .47], [-1.4, 2.5, .21]] as const) {
    view.rotation.set(pitch, yaw, 0, 'YXZ')
    game.inventory.reload = reload * m4a4.reloadTime
    weapon.pose(game, view, 0, 0, false, [])
    weapon.scene.updateMatrixWorld()
    key.shadow.updateMatrices(key)
    const world = key.position.clone().sub(key.target.position).applyQuaternion(view.quaternion)
    assert.ok(world.distanceTo(hour.sunlight) < 1e-6)
    const gear = ['Magazine', 'Receiver'].map(name => rifle.getObjectByName(name))
    for (const part of [glove(weapon, 'Left'), glove(weapon, 'Right'), ...gear]) {
      assert.ok(part instanceof Mesh && part.castShadow && part.receiveShadow)
      for (let i = 0; i < part.geometry.getAttribute('position').count; i += 13) {
        part.getVertexPosition(i, point).applyMatrix4(part.matrixWorld).project(key.shadow.camera)
        assert.ok(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) < 1, part.name)
      }
    }
  }

  const depth = new DepthTexture(1536, 1536)
  depth.compareFunction = LessEqualCompare
  const target = key.shadow.map = new WebGLRenderTarget(1536, 1536, { depthTexture: depth })
  key.shadow.updateMatrices(key)
  assert.equal(target.texture.format, RedFormat)
  assert.equal(target.depthTexture?.compareFunction, LessEqualCompare)
  let released = 0
  target.addEventListener('dispose', () => released++)
  weapon.resizeShadow(1536)
  assert.equal(released, 0)
  weapon.resizeShadow(0)
  assert.equal(released, 1)
  assert.ok(!key.castShadow && !key.shadow.map)
})

test('the AWP caps sit inside circular metal lips at both ends of the scope', async t => {
  const weapon = await rig(t)
  const rifle = weapon.scene.getObjectByName('AWP')!
  const shell = rifle.getObjectByName('Receiver')!
  rifle.updateMatrixWorld()
  const ray = new Raycaster()
  const axis = .06072
  for (const [z, name, radius, rim] of [[.07, 'Eyepiece', .015, .018], [-.2837, 'Objective', .026, .03]] as const) {
    const side = Math.sign(z)
    const first = (x: number) => {
      ray.set(new Vector3(x, axis, side * .4), new Vector3(0, 0, -side))
      return ray.intersectObject(rifle)[0]!
    }
    const centre = first(0)
    assert.equal(centre.object.name, name)
    assert.equal(first(radius).object.name, name)
    assert.ok(first(radius).distance > centre.distance)
    assert.equal(first(rim).object, shell)

    // Sample between vertices as well as on them: a coarse polygon can
    // have perfectly equidistant vertices yet a visibly flat silhouette.
    for (const outside of [false, true]) {
      const distances = Array.from({ length: 45 }, (_, i) => {
        const angle = i * 2 * Math.PI / 45
        const direction = new Vector3(Math.cos(angle), Math.sin(angle), 0)
        const origin = new Vector3(0, axis, z)
        if (outside) origin.addScaledVector(direction, .036)
        ray.set(origin, outside ? direction.negate() : direction)
        const hit = ray.intersectObject(shell, false)[0]
        assert.ok(hit)
        return hit.distance
      })
      assert.ok(Math.max(...distances) - Math.min(...distances) < .0001, name)
    }
  }
})

test('the AWP metalwork follows the world, not the fixed hand camera', async t => {
  const weapon = await rig(t)
  const game = new Round([], [], starts.long)
  game.inventory.issue(awp)
  const view = new PerspectiveCamera()
  view.rotation.set(.31, .62, 0, 'YXZ')
  weapon.pose(game, view, 0, 0, false, [])
  const reflected = new Vector3(0, 0, 1).applyEuler(weapon.scene.environmentRotation).applyQuaternion(view.quaternion)
  assert.ok(reflected.distanceTo(new Vector3(0, 0, 1)) < 1e-6)
  game.step({ ...idle, action: 'secondary' })
  weapon.pose(game, view, 0, game.time, false, [])
  assert.equal(weapon.scene.environmentRotation.y, 0)
})

test('the AWP firing hand follows the bolt without dragging the scope or supporting hand', async t => {
  const weapon = await rig(t)
  const game = new Round(solids, [], starts.long)
  game.inventory.issue(awp)
  const rifle = weapon.scene.getObjectByName('AWP')!
  const bolt = rifle.getObjectByName('Bolt')!
  const magazine = rifle.getObjectByName('Magazine')!
  const seat = magazine.position.clone()
  const view = new PerspectiveCamera()
  weapon.pose(game, view, 0, game.time, false, [])
  const anchors = [rifle.getObjectByName('Eyepiece')!, joint(weapon, 'Left', 'Hand')].map(node => (
    { node, rest: node.getWorldPosition(new Vector3()) }
  ))
  const grip = rifle.worldToLocal(wrist(weapon, 'Right'))
  assert.ok(game.step({ ...idle, fire: true }))
  const poses: Vector3[] = []
  let travel = 0
  for (let i = 0; i < 96; i++) {
    game.step(idle)
    weapon.pose(game, view, 0, game.time, false, [])
    assert.ok(magazine.position.equals(seat))
    // After recoil, allow only millimetres of breathing motion.
    if (game.time > .16) {
      for (const { node, rest } of anchors) assert.ok(node.getWorldPosition(new Vector3()).distanceTo(rest) < .005)
    }
    if (game.inventory.boltEvent === 'eject') assert.ok(bolt.rotation.z > .5 && bolt.position.z > .05)
    if (bolt.position.z > .01) poses.push(bolt.worldToLocal(wrist(weapon, 'Right')))
    travel = Math.max(travel, bolt.position.z)
  }
  assert.ok(travel > .09 && poses.length > 2)
  assert.ok(poses.every(place => place.distanceTo(poses[0]!) < .001))
  assert.equal(bolt.position.z, 0)
  assert.ok(rifle.worldToLocal(wrist(weapon, 'Right')).distanceTo(grip) < 1e-6)
})

test('pistols and rifles keep the hip camera on secondary input and reduced motion suppresses muzzle light', async t => {
  const weapon = await rig(t)
  const flash = weapon.scene.getObjectByProperty('isSprite', true)
  const light = weapon.scene.getObjectByProperty('isPointLight', true)
  assert.ok(flash instanceof Sprite && light instanceof PointLight)
  const game = equippedRound(solids, [], starts.long)
  const view = new PerspectiveCamera(69, 16 / 9)
  const aim = { ...idle, aim: true }

  for (const action of ['primary', 'secondary'] as const) {
    game.step({ ...aim, action })
    for (let i = 0; i < 32; i++) game.step(aim)
    assert.equal(game.aim, 0)
    for (let shot = 0; shot < 6; shot++) {
      assert.ok(game.step({ ...aim, fire: true, firePressed: true }))
      weapon.pose(game, view, game.aim, game.time, false, [])
      assert.ok(flash.visible && light.intensity > 0)
      assert.ok(Math.abs(weapon.camera.fov - 46.8) < .1)

      weapon.pose(game, view, game.aim, game.time, true, [])
      assert.ok(!flash.visible && light.intensity === 0)
      for (let i = 0; i < 14; i++) game.step(aim)
    }
  }
})

test('holding a smoke keeps the muzzle light registered but extinguishes its last shot', async t => {
  const weapon = await rig(t)
  const game = equippedRound([], [], starts.long)
  const view = new PerspectiveCamera()
  const light = weapon.scene.getObjectByProperty('isPointLight', true)
  const flash = weapon.scene.getObjectByProperty('isSprite', true)
  assert.ok(light instanceof PointLight && flash instanceof Sprite)
  game.step({ ...idle, fire: true })
  weapon.pose(game, view, 0, game.time, false, [])
  assert.ok(light.intensity > 0)
  const emitter = flash.parent!.localToWorld(new Vector3(0, .055, 0))
  assert.ok(emitter.distanceTo(light.getWorldPosition(new Vector3())) < 1e-6)

  game.step({ ...idle, action: 'smoke' })
  weapon.pose(game, view, 0, game.time, false, [])
  const lights: PointLight[] = []
  weapon.scene.traverseVisible(node => { if (node instanceof PointLight) lights.push(node) })
  assert.ok(weapon.grenades.hand.visible && lights.includes(light))
  assert.equal(light.intensity, 0)
})

test('the gas of a blast outlives the grenade, and with reduced motion there is only a faint glow', t => {
  mockCanvas(t)
  const effects = new Impacts([], hour.sunlight, new Texture())
  const game = new Round([], [], starts.long), view = new PerspectiveCamera()
  const burst = (kind: 'he' | 'flash', time: number) => {
    const item = new Grenade({ kind, strength: 'underhand' }, game.human, [], 0)
    item.burst = time
    return item
  }
  const update = (time: number, items: Grenade[], reduced = false) => {
    effects.update(time, items, reduced, view, .001)
    return effects.group.children.filter(o => o instanceof Sprite && o.visible) as Sprite[]
  }

  // The first frame only lets the driver prepare itself.
  update(.5, [])
  assert.equal(update(.9, []).length, 0)
  assert.ok(!effects.veiled)

  update(1, [burst('he', 1)])
  assert.ok(effects.veiled && effects.blast.light.intensity > 0)
  update(1.7, [])
  assert.ok(effects.veiled && !effects.blast.light.intensity)
  update(3, [])
  assert.ok(!effects.veiled)

  assert.ok(update(4, [burst('flash', 4)])[0]!.material.color.r > 1)
  for (const kind of ['he', 'flash'] as const) {
    const [glow, more] = update(8, [burst(kind, 8)], true)
    assert.ok(glow && !more && glow.material.color.r <= 1 && glow.material.opacity < .5)
    assert.ok(!effects.veiled && !effects.blast.light.intensity)
  }

  update(9, [burst('he', 9)])
  effects.reset()
  assert.ok(!effects.veiled)
})

test('both AWP stops magnify the scene around the same axis without enlarging markers', () => {
  for (const aspect of [4 / 3, 16 / 9, 21 / 9]) {
    function offset(level: ScopeLevel, marker = false) {
      const camera = new PerspectiveCamera(worldFov(level ? 1 : 0, level), aspect)
      assert.equal(new Vector3(0, 0, -10).project(camera).x, 0)
      return new Vector3(.25 * (marker ? markerScale(camera.fov) : 1), 0, -10).project(camera).x
    }
    const hip = offset(0)
    assert.ok(Math.abs(offset(1) / hip - 2.75) < .01)
    assert.ok(Math.abs(offset(2) / hip - 11.43) < .01)
    assert.ok(Math.abs(offset(1, true) - hip) < 1e-6)
    assert.ok(Math.abs(offset(2, true) - hip) < 1e-6)
  }
})

test('the scope tells layers 4 mm apart at 70 m, and no lens cuts into a ceiling above the eye', () => {
  for (const level of [0, 1, 2] as const) for (const aim of [0, .5, 1]) {
    const fov = worldFov(aim, level), near = nearPlane(fov)
    // 24 bits of depth, with both surfaces off by up to one step.
    if (level && aim === 1) assert.ok(2 * 70 ** 2 / near / 2 ** 24 < .004)
    // The eye keeps 17 cm below solid ceilings. Some beams hang 10 cm lower.
    assert.ok(near < (fov > 60 ? .07 : .17))
  }
})

test('world effects start at the projected ports even before the first draw and stop at close cover', async t => {
  const weapon = await rig(t)
  const rifle = weapon.scene.getObjectByName('AWP')!
  const game = equippedRound([], [], { x: 0, y: 0, z: 0, yaw: .9 })
  game.inventory.issue(awp)
  game.player.pitch = -.3
  for (const [aim, level] of [[0, 0], [.6, 1], [1, 1], [1, 2]] as const) {
    game.aim = aim
    const camera = new PerspectiveCamera(worldFov(aim, level), 16 / 9, .048, 295)
    camera.position.copy(game.player.eye)
    camera.rotation.set(game.pitch, -game.yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
    const { port, muzzle } = weapon.outlets(game, [], camera.fov, false)
    weapon.pose(game, camera, aim, game.time, false, [])
    for (const [name, position] of [['Ejection', port], ['Muzzle', muzzle]] as const) {
      const screen = rifle.getObjectByName(name)!.getWorldPosition(new Vector3()).project(weapon.camera)
      const actual = position.project(camera)
      assert.ok(Math.hypot(screen.x - actual.x, screen.y - actual.y) < 1e-6)
    }
  }

  game.player.yaw = game.player.pitch = 0
  const wall = block('wall', -2, -.4, 2, -.35, 0, 3)
  const { muzzle } = weapon.outlets(game, [wall], worldFov(1, 2), false)
  assert.ok(muzzle.z > -.35 && muzzle.z < -.3)
})

test('brass strikes a thin gate, settles on a crate and expires independently of the camera', () => {
  const world = [doorLeaf(.5, -2, .5, 2, .025, 0, 3), block('crate', -2, -2, 2, 2, 0, .5)]
  const game = new Round(world, [], { x: 0, y: 0, z: 0, yaw: 0 })
  const brass = new Brass()
  game.shots = 1
  brass.eject(game, new Vector3(0, 1.5, 0), 2)
  game.player.look(Math.PI, 1)
  const hits = []
  for (let i = 1; i <= 100; i++) {
    for (const strike of brass.step(world, i * tick)) hits.push(strike.material)
  }
  assert.equal(hits[0], 'metal')
  assert.ok(hits.includes('wood'))
  brass.draw(100 * tick, 1, false)
  const matrix = new Matrix4()
  brass.mesh.getMatrixAt(0, matrix)
  const position = new Vector3().setFromMatrixPosition(matrix)
  assert.ok(position.x < .5 && position.y > .5 && position.y < .51)
  assert.ok(Math.abs(matrix.elements[5]) < 1e-6)
  brass.step(world, 2)
  brass.draw(2, 1, false)
  assert.equal(brass.mesh.visible, false)
})

test('weapon lighting follows elapsed time across a doorway and resets immediately on restart', async t => {
  const weapon = await rig(t)
  const game = equippedRound([], [], starts.long)
  const view = new PerspectiveCamera(69, 16 / 9)
  const roof = block('deck', -2, -3, 2, 2, .5, .8)
  function exposure(time: number, sunlit: boolean) {
    weapon.pose(game, view, 0, time, false, sunlit ? [] : [roof])
    return weapon.scene.environmentIntensity
  }

  const shade = exposure(0, false)
  const first = exposure(1 / 60, true)
  const second = exposure(2 / 60, true)
  assert.ok(shade < first && first < second)
  assert.equal(exposure(2 / 60, true), second)

  weapon.reset()
  assert.equal(exposure(0, false), shade)
  assert.ok(Math.abs(exposure(1 / 30, true) - second) < 1e-10)
  weapon.reset()
  const sun = exposure(0, true)
  const entering = exposure(1 / 60, false)
  assert.ok(sun > second && sun > entering && entering > shade)

  weapon.reset()
  weapon.pose(game, view, 0, 0, false, [{ ...roof, z1: 0 }])
  assert.ok(weapon.scene.environmentIntensity > shade && weapon.scene.environmentIntensity < sun)
})

test('no arm reaches far into the picture, and a reload leaves the gun where it is held', async t => {
  const weapon = await rig(t)
  const view = new PerspectiveCamera(69, 16 / 9)
  for (const spec of Object.values(firearms)) {
    const game = new Round([], [], starts.long)
    game.inventory.issue(spec)
    game.inventory.active!.ammo = 0
    const model = weapon.scene.getObjectByName(spec.name)!
    const at = (share: number) => {
      game.inventory.reload = share && (1 - share) * spec.reloadTime
      assert.ok(weapon.pose(game, view, 0, 0, true, []))
    }
    // Hardly more than a hand's breadth of the forearm shows.
    at(0)
    for (const side of ['Left', 'Right'] as const) {
      const elbow = joint(weapon, side, 'Forearm').localToWorld(new Vector3(0, 0, .2)).project(weapon.camera)
      assert.ok(elbow.y < -1, `${spec.name} ${side} ${elbow.y}`)
    }
    const rest = model.position.clone()
    for (let share = .01; share < 1; share += .01) {
      at(share)
      assert.ok(model.position.distanceTo(rest) < .08 && model.position.z > rest.z - .05, `${spec.name} ${share}`)
    }
  }
})

test('a view narrower than 4:3 keeps the width of the gear and a wider one its height', async t => {
  const weapon = await rig(t)
  const game = equippedRound([], [], starts.long)
  const muzzle = (aspect: number) => {
    assert.ok(weapon.pose(game, new PerspectiveCamera(69, aspect), 0, 0, true, []))
    return weapon.scene.getObjectByName('M4A4')!.getObjectByName('Muzzle')!.getWorldPosition(new Vector3()).project(weapon.camera)
  }
  const normal = muzzle(4 / 3)
  assert.ok(Math.abs(muzzle(.6).x - normal.x) < 1e-6 && Math.abs(muzzle(21 / 9).y - normal.y) < 1e-6)
})

test('kill-feed silhouettes keep the side proportions of each weapon', async t => {
  const weapon = await rig(t)
  for (const name of [...Object.keys(firearms), 'Knife']) {
    const model = weapon.scene.getObjectByName(name)
    assert.ok(model instanceof Group)
    const mesh = name === 'Knife' ? model.getObjectByName('Blade')! : worldGun(model)
    const size = new Box3().setFromObject(mesh, true).getSize(new Vector3())
    const file = name.toLowerCase().replace(' ', '-')
    const svg = await readFile(new URL(`../assets/weapons/${file}.svg`, import.meta.url), 'utf8')
    const bounds = /viewBox="0 (-?\d+) (\d+) (\d+)"/.exec(svg)
    assert.ok(bounds)
    const height = Number(bounds[3])
    const drawn = height + 2 * Number(bounds[1])
    assert.equal(drawn / height, name === 'AWP' ? .8 : 1)
    assert.ok(Math.abs(Number(bounds[2]) - drawn * size.z / size.y) < 1, name)
  }
})

test('a distant gun casts as one assembly without affecting the original or a nearer pooled clone', async () => {
  const camera = new PerspectiveCamera(worldFov(0, 0), 16 / 9)
  const range = gunRange(camera, 1080)
  for (const file of ['usp.glb', 'desert-eagle.glb', 'ak-47.glb', 'm4a4.glb', 'awp.glb'] as const) {
    const asset = await loadAsset(file)
    const select = gunDetail([asset])
    if (file === 'awp.glb') fitScopeGlass(asset.scene)
    const original = asset.scene.getObjectByName('Receiver')
    assert.ok(original instanceof Mesh)
    const gun = worldGun(asset.scene)
    gun.position.z = -30
    const bounds = new Box3().setFromObject(gun, true)
    const parts = gun.children.filter(child => child instanceof Mesh)
    const indices = parts.reduce((count, mesh) => count + mesh.geometry.index.count, 0)
    const flash = new Sprite()
    gun.add(flash)
    select(gun, camera, range)

    const [assembly] = parts.filter(mesh => mesh.visible)
    assert.ok(assembly?.castShadow && flash.visible)
    assert.equal(parts.filter(mesh => mesh.visible).length, 1)
    assert.equal(assembly.material, original.material)
    assert.ok(assembly.geometry.index.count < indices / 4)
    const reduced = new Box3().setFromObject(assembly, true)
    assert.ok(bounds.min.distanceTo(reduced.min) < .003 && bounds.max.distanceTo(reduced.max) < .003)

    const other = gun.clone()
    other.position.z = -2
    other.updateMatrixWorld()
    select(other, camera, range)
    const close = other.getObjectByName('Receiver')
    assert.ok(close instanceof Mesh && close.geometry === original.geometry)
    assert.ok(other.children.every(part => part.visible))
    assert.notEqual(assembly.geometry, original.geometry)
  }
})

test('the USP remains off-centre and both guns lie flat on the ground', async context => {
  const weapon = await rig(context)
  const rifle = weapon.scene.getObjectByName('M4A4')!
  const game = equippedRound(solids, [], starts.long)
  const view = new PerspectiveCamera(69, 16 / 9)
  game.step({ ...idle, action: 'secondary' })
  for (let index = 0; index < 32; index++) game.step({ ...idle, aim: true })
  weapon.pose(game, view, game.aim, game.time, false, [])
  const pistol = weapon.scene.getObjectByName('USP')!
  assert.ok(pistol.visible && !rifle.visible)
  pistol.updateMatrixWorld()
  const sight = pistol.getObjectByName('Sight')!.getWorldPosition(new Vector3()).project(weapon.camera)
  assert.ok(sight.x > .1 && sight.y < -.1)

  game.step({ ...idle, action: 'drop' })
  game.step({ ...idle, action: 'drop' })
  weapon.pose(game, view, 0, game.time, false, [])
  assert.ok(!pistol.visible && !rifle.visible)
  for (let i = 0; i < 128; i++) game.step(idle)
  const { pickups } = weapon
  pickups.update(game.drops)
  const ground = pickups.group.children.filter(model => model.visible)
  assert.equal(ground.length, 2)
  for (const model of ground) {
    const bounds = new Box3().setFromObject(model, true)
    assert.ok(model.visible && bounds.min.y >= 0 && bounds.max.y < .1)
  }
  pickups.update([...game.drops, { ...lying(starts.south), gun: new Firearm(m4a4) }])
  const rifles = pickups.group.children.filter(model => model.visible && model.name === 'M4A4')
  assert.equal(rifles.length, 2)
  assert.ok(rifles[0]!.position.distanceTo(rifles[1]!.position) > 1)
  pickups.update([])
  assert.ok(pickups.group.children.every(model => !model.visible))
})

test('only the AWP scopes, and each magazine reload waits for the current action to finish', async context => {
  const weapon = await rig(context)
  const view = new PerspectiveCamera(69, 16 / 9)
  const ray = new Raycaster(new Vector3(), new Vector3(0, 0, -1))
  for (const spec of Object.values(firearms)) {
    const game = new Round(solids, [], starts.long)
    game.inventory.issue(spec)
    for (let i = 0; i < 16; i++) game.step({ ...idle, aim: true })
    weapon.pose(game, view, game.aim, game.time, false, [])
    const model = weapon.scene.getObjectByName(spec.name)!
    model.updateMatrixWorld()
    assert.ok(model.visible)
    assert.equal(game.scoped, spec === awp)
    if (!game.scoped) {
      const opaque: Mesh[] = []
      model.traverseVisible(part => {
        if (part instanceof Mesh && !part.material.transparent) opaque.push(part)
      })
      assert.equal(ray.intersectObjects(opaque, false).length, 0, spec.name)
    }

    const magazine = model.getObjectByName('Magazine')!
    const seat = magazine.position.clone()
    assert.ok(game.step({ ...idle, fire: true }))
    game.step({ ...idle, reload: true })
    if (spec === awp) {
      assert.ok(game.inventory.cycling && !game.inventory.reload)
      for (let i = 1; i < Math.ceil(awp.interval / tick); i++) game.step(idle)
    }
    assert.equal(game.inventory.reload, spec.reloadTime)
    for (let i = 0; i < .37 * spec.reloadTime / tick; i++) game.step(idle)
    weapon.pose(game, view, game.aim, game.time, false, [])
    assert.ok(magazine.position.y < seat.y - .15, spec.name)
    assert.ok(!game.scoped)
  }
})
